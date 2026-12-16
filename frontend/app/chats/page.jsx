"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import { usePermissions, useWorkspace } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import { useFormatters } from "@/i18n/useFormatters";
import * as chatService from "@/services/chatService";
import { WORKSPACE_TYPES } from "@/models/constants";
import { PERMISSIONS } from "@/utils/permissions";
import { getErrorMessageKey } from "@/utils/errors";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import Icon from "@/components/Icon";
import { ConfirmDialog } from "@/components/Modal";
import EntityFormModal from "@/components/EntityFormModal";

const POLL_INTERVAL_MS = 5000;

// Full Workspace & Team Chat: channels sidebar, message feed, Tehran timestamps, live polling, and mobile toggle.
export default function ChatsPage() {
  const t = useTranslations();
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const { can } = usePermissions();
  const { showToast } = useToast();
  const fmt = useFormatters();

  const [channels, setChannels] = useState([]);
  const [activeChannelId, setActiveChannelId] = useState(null);
  const [loadingChannels, setLoadingChannels] = useState(true);

  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [mobileShowList, setMobileShowList] = useState(false);

  const messagesEndRef = useRef(null);

  const isOrg = activeWorkspace.type === WORKSPACE_TYPES.ORGANIZATION;

  const getChannelName = (chn) =>
    chn?.isDefault
      ? t(isOrg ? "chats.defaultOrgChannelName" : "chats.defaultPersonalChannelName")
      : chn?.name ?? "";

  const getChannelDesc = (chn) =>
    chn?.isDefault
      ? t(isOrg ? "chats.defaultOrgChannelDesc" : "chats.defaultPersonalChannelDesc")
      : chn?.description ?? "";

  const canPost = !isOrg || can(PERMISSIONS.DISCUSSION_POST);
  const canDeleteChannel = (chn) =>
    !chn.isDefault && (!isOrg || chn.createdBy === user?.id || can(PERMISSIONS.TEAM_EDIT));

  // Loads workspace channels and selects the first channel when none is active.
  const loadChannels = useCallback(async () => {
    setLoadingChannels(true);
    try {
      const list = await chatService.listChannels({ workspaceId: activeWorkspace.id });
      const safe = Array.isArray(list) ? list : [];
      setChannels(safe);
      setActiveChannelId((prev) =>
        prev && safe.some((c) => c.id === prev) ? prev : safe[0]?.id ?? null
      );
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setLoadingChannels(false);
    }
  }, [activeWorkspace.id, showToast, t]);

  useEffect(() => {
    setActiveChannelId(null);
    setMessages([]);
    loadChannels();
  }, [loadChannels]);

  // Loads messages for the active channel cleanly with optional silent background refresh.
  const loadMessages = useCallback(
    async (channelId, { silent = false, signal } = {}) => {
      if (!channelId) return;
      if (!silent) setLoadingMessages(true);
      try {
        const list = await chatService.listMessages(channelId, { signal });
        setMessages(Array.isArray(list) ? list : []);
      } catch (err) {
        if (err?.name !== "AbortError" && !silent) {
          showToast(t(getErrorMessageKey(err)), { type: "error" });
        }
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [showToast, t]
  );

  useEffect(() => {
    if (!activeChannelId) return undefined;
    const controller = new AbortController();
    loadMessages(activeChannelId, { signal: controller.signal });

    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        loadMessages(activeChannelId, { silent: true });
      }
    }, POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [activeChannelId, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeChannelId]);

  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId) ?? null,
    [channels, activeChannelId]
  );

  // Creates a custom channel and switches to it immediately.
  const handleCreateChannel = async ({ name, description }) => {
    const created = await chatService.createChannel({
      workspaceId: activeWorkspace.id,
      name,
      description,
    });
    showToast(t("chats.channelCreated"));
    await loadChannels();
    if (created?.id) {
      setActiveChannelId(created.id);
      setMobileShowList(false);
    }
  };

  // Deletes a custom channel after confirmation.
  const handleConfirmDeleteChannel = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await chatService.deleteChannel(deleteTarget.id);
      showToast(t("chats.channelDeleted"));
      setDeleteTarget(null);
      await loadChannels();
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setDeleting(false);
    }
  };

  // Sends a message to the active channel while guarding against duplicate submits.
  const handleSendMessage = async (event) => {
    event?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !activeChannelId || !canPost || sending) return;

    setSending(true);
    try {
      const created = await chatService.postMessage({ channelId: activeChannelId, body: trimmed });
      setMessages((prev) => [...prev, created]);
      setDraft("");
      setChannels((prev) =>
        prev.map((c) =>
          c.id === activeChannelId ? { ...c, messageCount: (c.messageCount || 0) + 1 } : c
        )
      );
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">{t("chats.title")}</h1>
          <p className="page__subtitle">{t("chats.subtitle")}</p>
        </div>

        <div className="page__actions">
          <Button
            variant="secondary"
            size="sm"
            className="chat-mobile-toggle"
            onClick={() => setMobileShowList((prev) => !prev)}
          >
            <Icon name="menu" />
            <span>{t("chats.showChannels")}</span>
          </Button>
          {canPost && (
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Icon name="plus" />
              <span>{t("chats.newChannel")}</span>
            </Button>
          )}
        </div>
      </div>

      <section className="chat-layout">
        <aside className="chat-sidebar" data-mobile-hidden={mobileShowList ? "false" : "true"}>
          <div className="chat-sidebar__head">
            <strong>{t("chats.channels")}</strong>
            <span className="badge">{fmt.number(channels.length)}</span>
          </div>

          <div className="chat-sidebar__list">
            {loadingChannels ? (
              <div className="empty-state" style={{ padding: 20 }}>
                <span className="spinner" aria-hidden="true" />
              </div>
            ) : (
              channels.map((chn) => {
                const isActive = chn.id === activeChannelId;
                return (
                  <div
                    key={chn.id}
                    className={`chat-channel-item ${isActive ? "chat-channel-item--active" : ""}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setActiveChannelId(chn.id);
                      setMobileShowList(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setActiveChannelId(chn.id);
                        setMobileShowList(false);
                      }
                    }}
                  >
                    <div className="chat-channel-item__main">
                      <Icon name="chat" />
                      <span className="truncate">{getChannelName(chn)}</span>
                    </div>

                    <div className="inline-stack" style={{ gap: 4 }}>
                      {chn.isDefault && <span className="badge">{t("chats.defaultBadge")}</span>}
                      {canDeleteChannel(chn) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          aria-label={t("chats.deleteChannel")}
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(chn);
                          }}
                        >
                          <Icon name="trash" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        <div className="chat-main" data-mobile-hidden={mobileShowList ? "true" : "false"}>
          {!activeChannel ? (
            <div className="empty-state" style={{ flex: 1 }}>
              <p>{t("chats.selectChannel")}</p>
            </div>
          ) : (
            <>
              <header className="chat-main__head">
                <div className="vertical-stack" style={{ gap: 2 }}>
                  <strong>{getChannelName(activeChannel)}</strong>
                  {getChannelDesc(activeChannel) && (
                    <span className="text-secondary" style={{ fontSize: 12 }}>
                      {getChannelDesc(activeChannel)}
                    </span>
                  )}
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => loadMessages(activeChannel.id)}
                  disabled={loadingMessages}
                >
                  <span>{t("chats.refresh")}</span>
                </Button>
              </header>

              <div className="chat-main__messages">
                {loadingMessages && messages.length === 0 ? (
                  <div className="empty-state">
                    <span className="spinner" aria-hidden="true" />
                    <span>{t("common.loading")}</span>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="empty-state">
                    <p>{t("chats.emptyMessages")}</p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.authorId === user?.id;
                    return (
                      <div
                        key={msg.id}
                        className={`chat-bubble-row ${isMine ? "chat-bubble-row--mine" : ""}`}
                      >
                        <Avatar
                          user={{ displayName: msg.authorName, avatarUrl: msg.authorAvatar }}
                          size="sm"
                        />
                        <div className="chat-bubble">
                          <div className="chat-bubble__meta">
                            <span className="chat-bubble__author">{msg.authorName}</span>
                            <span className="chat-bubble__time">
                              {msg.createdAt ? fmt.relative(msg.createdAt) : ""}
                            </span>
                          </div>
                          <p className="chat-bubble__body">{msg.body}</p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {canPost && (
                <form className="chat-composer" onSubmit={handleSendMessage}>
                  <textarea
                    className="textarea chat-composer__input"
                    rows={1}
                    placeholder={t("chats.composerPlaceholder")}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                  />
                  <Button
                    variant="primary"
                    type="submit"
                    loading={sending}
                    disabled={!draft.trim()}
                    aria-label={t("chats.send")}
                  >
                    <Icon name="send" />
                    <span>{t("chats.send")}</span>
                  </Button>
                </form>
              )}
            </>
          )}
        </div>
      </section>

      <EntityFormModal
        open={createOpen}
        title={t("chats.createChannel")}
        nameLabel={t("chats.channelName")}
        namePlaceholder={t("chats.channelPlaceholder")}
        descriptionLabel={t("chats.channelDescription")}
        submitLabel={t("common.create")}
        onSubmit={handleCreateChannel}
        onClose={() => setCreateOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t("chats.deleteConfirmTitle")}
        message={
          deleteTarget
            ? t("chats.deleteConfirmMessage", { name: deleteTarget.name })
            : ""
        }
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleConfirmDeleteChannel}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
