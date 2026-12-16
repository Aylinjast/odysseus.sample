"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useAppLocale } from "@/i18n/I18nProvider";
import { useWorkspace } from "@/context/WorkspaceContext";
import * as aiService from "@/services/aiService";
import { createId } from "@/utils/id";
import { readStorage, writeStorage } from "@/utils/storage";
import { STORAGE_KEYS } from "@/utils/storageKeys";
import Button from "./Button";
import Icon from "./Icon";

const FAB_SIZE = 52;
const MARGIN = 16;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// Draggable floating AI robot button ("تسکی / Tasky") with posRef persistence and anchored chat popup.
export default function TaskyChatWidget() {
  const t = useTranslations();
  const { locale, dir } = useAppLocale();
  const { activeWorkspace } = useWorkspace();

  const [pos, setPos] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([
    { id: "greeting", role: "assistant", messageKey: "chatWidget.greeting" },
  ]);

  const posRef = useRef(null);
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });
  const listRef = useRef(null);

  const commitPos = useCallback((next) => {
    posRef.current = next;
    setPos(next);
  }, []);

  useEffect(() => {
    const saved = readStorage(STORAGE_KEYS.taskyPosition, null);
    const maxX = window.innerWidth - FAB_SIZE - MARGIN;
    const maxY = window.innerHeight - FAB_SIZE - MARGIN;
    const defaultX = dir === "rtl" ? MARGIN : maxX;
    const initial =
      saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)
        ? { x: clamp(saved.x, MARGIN, maxX), y: clamp(saved.y, MARGIN, maxY) }
        : { x: defaultX, y: maxY };
    commitPos(initial);

    const onResize = () => {
      if (!posRef.current) return;
      commitPos({
        x: clamp(posRef.current.x, MARGIN, window.innerWidth - FAB_SIZE - MARGIN),
        y: clamp(posRef.current.y, MARGIN, window.innerHeight - FAB_SIZE - MARGIN),
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [dir, commitPos]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, messages, sending]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!pos) return null;

  const onPointerDown = (event) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      origX: posRef.current.x,
      origY: posRef.current.y,
    };
    setDragging(true);
  };

  const onPointerMove = (event) => {
    if (!dragRef.current.active) return;
    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
    const nextX = clamp(dragRef.current.origX + dx, MARGIN, window.innerWidth - FAB_SIZE - MARGIN);
    const nextY = clamp(dragRef.current.origY + dy, MARGIN, window.innerHeight - FAB_SIZE - MARGIN);
    commitPos({ x: nextX, y: nextY });
  };

  const onPointerUp = () => {
    if (!dragRef.current.active) return;
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    setDragging(false);
    if (wasDrag) {
      writeStorage(STORAGE_KEYS.taskyPosition, posRef.current);
    } else {
      setOpen((prev) => !prev);
    }
  };

  const sendText = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const userMsg = { id: createId("msg"), role: "user", content: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);
    try {
      const reply = await aiService.sendMessage({
        message: trimmed,
        history: messages.map((m) => ({
          role: m.role,
          content: m.content ?? t(m.messageKey),
        })),
        locale,
        workspaceId: activeWorkspace.id,
      });
      setMessages((prev) => [...prev, reply]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: createId("msg"), role: "assistant", messageKey: "chatWidget.error" },
      ]);
    } finally {
      setSending(false);
    }
  };

  const winWidth = typeof window !== "undefined" ? Math.min(360, window.innerWidth - 16) : 360;
  const winHeight = typeof window !== "undefined" ? Math.min(480, window.innerHeight - 16) : 480;
  const winX =
    typeof window !== "undefined"
      ? clamp(pos.x + FAB_SIZE - winWidth, 8, window.innerWidth - winWidth - 8)
      : 16;
  const winY =
    typeof window !== "undefined"
      ? clamp(pos.y - winHeight - 12, 8, window.innerHeight - winHeight - 8)
      : 16;

  const chips = [
    t("chatWidget.chips.createTask"),
    t("chatWidget.chips.planWeek"),
    t("chatWidget.chips.summarize"),
  ];

  return (
    <>
      <button
        type="button"
        className={`tasky-fab ${dragging ? "tasky-fab--dragging" : ""}`}
        style={{ "--tasky-x": `${pos.x}px`, "--tasky-y": `${pos.y}px` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        aria-label={open ? t("chatWidget.close") : t("chatWidget.open")}
        title={t("chatWidget.shortName")}
      >
        <Icon name="robot" />
      </button>

      {open && (
        <section
          className="tasky-window"
          dir={dir}
          style={{ "--tasky-window-x": `${winX}px`, "--tasky-window-y": `${winY}px` }}
          aria-label={t("chatWidget.name")}
        >
          <div className="tasky-window__header">
            <span className="tasky-window__avatar">
              <Icon name="robot" />
            </span>
            <h3 className="tasky-window__title truncate">{t("chatWidget.name")}</h3>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label={t("chatWidget.close")}
              onClick={() => setOpen(false)}
            >
              <Icon name="close" />
            </Button>
          </div>

          <div className="tasky-window__messages" ref={listRef}>
            {messages.map((msg) => (
              <div key={msg.id} className={`tasky-message tasky-message--${msg.role}`}>
                {msg.content ?? t(msg.messageKey)}
              </div>
            ))}
            {sending && (
              <div className="tasky-message tasky-message--assistant tasky-message--pending">
                {t("chatWidget.thinking")}
              </div>
            )}
          </div>

          <div className="tasky-window__chips">
            {chips.map((chip) => (
              <button
                key={chip}
                type="button"
                className="tasky-chip"
                onClick={() => sendText(chip)}
                disabled={sending}
              >
                {chip}
              </button>
            ))}
          </div>

          <form
            className="tasky-window__form"
            onSubmit={(e) => {
              e.preventDefault();
              sendText(input);
            }}
          >
            <input
              type="text"
              className="input"
              placeholder={t("chatWidget.placeholder")}
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <Button variant="primary" type="submit" iconOnly loading={sending} aria-label={t("chatWidget.send")}>
              <Icon name="send" />
            </Button>
          </form>
        </section>
      )}
    </>
  );
}
