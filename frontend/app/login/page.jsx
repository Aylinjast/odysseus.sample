"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import { usePreferences } from "@/context/PreferencesContext";
import { useToast } from "@/context/ToastContext";
import { useFormatters } from "@/i18n/useFormatters";
import { extractIranPhoneDigits, formatIranPhoneDisplay, isValidIranMobile } from "@/utils/phone";
import { validateEmail, validateMinLength, validateRequired } from "@/utils/validation";
import { getErrorMessageKey } from "@/utils/errors";
import Button from "@/components/Button";
import Icon from "@/components/Icon";
import { PhoneInput, TextInput } from "@/components/FormControls";

// Bilingual authentication page supporting both Iranian Mobile + OTP and Email + Password.
export default function LoginPage() {
  const router = useRouter();
  const t = useTranslations();
  const { signIn, signUp, requestOtp, verifyOtp } = useAuth();
  const { locale, theme, snapshot, updatePreference } = usePreferences();
  const { showToast } = useToast();
  const fmt = useFormatters();

  const [authMethod, setAuthMethod] = useState(locale === "fa" ? "phone" : "email");
  const [emailMode, setEmailMode] = useState("signin"); // signin | signup
  const [otpStep, setOtpStep] = useState("phone"); // phone | code
  const [countdown, setCountdown] = useState(0);

  const [phone, setPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return undefined;
    const timer = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleSendOtp = async (event) => {
    event.preventDefault();
    const digits = extractIranPhoneDigits(phone);
    if (!isValidIranMobile(digits)) {
      setFieldErrors({ phone: t("auth.invalidPhone") });
      return;
    }
    setSubmitting(true);
    setFieldErrors({});
    try {
      const res = await requestOtp({ phone: digits });
      setOtpStep("code");
      setCountdown(res.expiresIn || 120);
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (event) => {
    event.preventDefault();
    if (!otpCode.trim()) {
      setFieldErrors({ otp: t("validation.required") });
      return;
    }
    setSubmitting(true);
    setFieldErrors({});
    try {
      await verifyOtp({
        phone: extractIranPhoneDigits(phone),
        code: otpCode,
        preferences: snapshot,
      });
      router.replace("/");
    } catch (err) {
      setFieldErrors({ otp: t(getErrorMessageKey(err)) });
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (event) => {
    event.preventDefault();
    const errs = {};
    if (emailMode === "signup") {
      const nameErr = validateRequired(fullName);
      if (nameErr) errs.fullName = t(nameErr);
    }
    const emailErr = validateEmail(email);
    if (emailErr) errs.email = t(emailErr);
    const passErr = validateMinLength(password, 6);
    if (passErr) {
      errs.password = typeof passErr === "string" ? t(passErr) : t(passErr.key, passErr.values);
    }
    if (emailMode === "signup" && password !== confirmPassword) {
      errs.confirmPassword = t("validation.passwordMismatch");
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    try {
      if (emailMode === "signup") {
        await signUp({ name: fullName, email, password, preferences: snapshot });
      } else {
        await signIn({ email, password });
      }
      router.replace("/");
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="card auth-card">
        <div className="auth-card__toolbar">
          <div className="auth-card__brand">
            <span className="sidebar__brand-mark">
              <Icon name="leaf" />
            </span>
            <span>{t("common.appName")}</span>
          </div>

          <div className="inline-stack">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => updatePreference("locale", locale === "fa" ? "en" : "fa")}
            >
              {locale === "fa" ? "EN" : "فا"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label={theme === "dark" ? t("navigation.lightMode") : t("navigation.darkMode")}
              onClick={() => updatePreference("theme", theme === "dark" ? "light" : "dark")}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} />
            </Button>
          </div>
        </div>

        <div>
          <h1 className="page__title" style={{ fontSize: "20px" }}>
            {authMethod === "email" && emailMode === "signup" ? t("auth.signUp") : t("auth.signIn")}
          </h1>
          <p className="page__subtitle">
            {authMethod === "email" && emailMode === "signup"
              ? t("auth.signUpSubtitle")
              : t("auth.signInSubtitle")}
          </p>
        </div>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            className="auth-tabs__btn"
            aria-selected={authMethod === "phone"}
            onClick={() => {
              setAuthMethod("phone");
              setFieldErrors({});
            }}
          >
            {t("auth.phoneTab")}
          </button>
          <button
            type="button"
            role="tab"
            className="auth-tabs__btn"
            aria-selected={authMethod === "email"}
            onClick={() => {
              setAuthMethod("email");
              setFieldErrors({});
            }}
          >
            {t("auth.emailTab")}
          </button>
        </div>

        {authMethod === "phone" ? (
          otpStep === "phone" ? (
            <form className="vertical-stack" onSubmit={handleSendOtp}>
              <PhoneInput
                label={t("auth.phoneLabel")}
                placeholder={t("auth.phonePlaceholder")}
                value={phone}
                onChange={(val) => {
                  setPhone(val);
                  if (fieldErrors.phone) setFieldErrors({});
                }}
                error={fieldErrors.phone}
                autoFocus
              />
              <Button variant="primary" type="submit" block loading={submitting}>
                {t("auth.sendCode")}
              </Button>
            </form>
          ) : (
            <form className="vertical-stack" onSubmit={handleVerifyOtp}>
              <p className="text-secondary">
                {t("auth.otpSentTo", { phone: formatIranPhoneDisplay(phone, locale) })}
              </p>
              <div className="auth-banner">{t("auth.otpDemoHint")}</div>
              <TextInput
                label={t("auth.otpLabel")}
                inputMode="numeric"
                dir="ltr"
                maxLength={6}
                placeholder="123456"
                value={otpCode}
                onChange={(e) => {
                  setOtpCode(e.target.value);
                  if (fieldErrors.otp) setFieldErrors({});
                }}
                error={fieldErrors.otp}
                autoFocus
              />
              <div className="otp-meta">
                <button
                  type="button"
                  className="auth-link"
                  onClick={() => {
                    setOtpStep("phone");
                    setOtpCode("");
                    setFieldErrors({});
                  }}
                >
                  {t("auth.editPhone")}
                </button>
                {countdown > 0 ? (
                  <span>{t("auth.resendIn", { seconds: fmt.number(countdown) })}</span>
                ) : (
                  <button type="button" className="auth-link" onClick={handleSendOtp} disabled={submitting}>
                    {t("auth.resendCode")}
                  </button>
                )}
              </div>
              <Button variant="primary" type="submit" block loading={submitting}>
                {t("auth.verifyAndSignIn")}
              </Button>
            </form>
          )
        ) : (
          <form className="vertical-stack" onSubmit={handleEmailSubmit}>
            {emailMode === "signup" && (
              <TextInput
                label={t("auth.fullName")}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                error={fieldErrors.fullName}
                autoFocus
              />
            )}
            <TextInput
              type="email"
              dir="ltr"
              label={t("auth.email")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
              autoFocus={emailMode === "signin"}
            />
            <TextInput
              type="password"
              dir="ltr"
              label={t("auth.password")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
            />
            {emailMode === "signup" && (
              <TextInput
                type="password"
                dir="ltr"
                label={t("auth.confirmPassword")}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={fieldErrors.confirmPassword}
              />
            )}
            <Button variant="primary" type="submit" block loading={submitting}>
              {emailMode === "signup" ? t("auth.signUp") : t("auth.signIn")}
            </Button>
            <div className="auth-footer-switch">
              <span>{emailMode === "signup" ? t("auth.haveAccount") : t("auth.noAccount")}</span>
              <button
                type="button"
                className="auth-link"
                onClick={() => {
                  setEmailMode((m) => (m === "signin" ? "signup" : "signin"));
                  setFieldErrors({});
                }}
              >
                {emailMode === "signup" ? t("auth.signIn") : t("auth.signUp")}
              </button>
            </div>
          </form>
        )}

        <div className="auth-banner">{t("auth.mockNotice")}</div>
      </div>
    </div>
  );
}
