/**
 * منطق صفحه احراز هویت اودیسئوس (auth.js)
 * ساختار بخش‌بندی‌شده برای خوانایی و یادگیری گام‌به‌گام
 */

// ==========================================================================
// ۱. تنظیمات اولیه و وضعیت (State)
// ==========================================================================
const API_BASE = 'http://127.0.0.1:8000';
const OTP_LENGTH = 6;
const OTP_SECONDS = 120; // ۲ دقیقه تایمر ارسال مجدد

// نکته تست: اگر هنوز سرور پایتون روشن نیست، مقدار زیر را true کن تا
// کل جریان ثبت‌نام، کد یکبارمصرف (کد نمونه: 123456) و ویرایش شماره را آفلاین ببینی.
const DEMO_MODE = false;

const authState = {
    currentView: 'loginView',
    loginMode: 'phone',        // 'phone' | 'email'
    forgotMode: 'phone',       // 'phone' | 'email'
    pendingPhone: '',          // شماره نرمال‌شده برای بک‌اند (مثلاً "09909414696")
    otpPurpose: 'login',       // 'login' | 'register' | 'reset'
    timerInterval: null,
    remainingSeconds: 0,
    isSubmitting: false,       // جلوگیری از ارسال تکراری درخواست‌ها
};

// ==========================================================================
// ۲. مدیریت تم روشن و تاریک (آیکون خورشید و ماه در گوشه بالا سمت چپ)
// ==========================================================================
const SUN_ICON_SVG = `
    <svg viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="4"></circle>
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
    </svg>`;

const MOON_ICON_SVG = `
    <svg viewBox="0 0 24 24">
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>
    </svg>`;

/** اعمال تم انتخاب‌شده روی تگ html و ذخیره در localStorage */
function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    localStorage.setItem('odysseus_theme', isDark ? 'dark' : 'light');

    const toggleBtn = document.getElementById('themeToggleBtn');
    const iconBox = document.getElementById('themeIcon');
    if (iconBox) iconBox.innerHTML = isDark ? SUN_ICON_SVG : MOON_ICON_SVG;
    if (toggleBtn) {
        toggleBtn.setAttribute('aria-label', isDark ? 'تغییر به تم روشن' : 'تغییر به تم تاریک');
    }
}

/** مقداردهی اولیه تم هنگام لود صفحه */
function initTheme() {
    const saved = localStorage.getItem('odysseus_theme');
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    applyTheme(saved || (prefersDark ? 'dark' : 'light'));

    document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        applyTheme(current === 'dark' ? 'light' : 'dark');
    });
}

// ==========================================================================
// ۳. ابزارهای تبدیل اعداد فارسی، پترن ۴-۳-۴ و نرمال‌سازی شماره موبایل ایران
// ==========================================================================
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/** تبدیل ارقام فارسی و عربی به انگلیسی (برای پردازش و ارسال به بک‌اند) */
function toEnglishDigits(value = '') {
    return String(value)
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** تبدیل ارقام انگلیسی به فارسی (برای نمایش به کاربر در صفحه) */
function toPersianDigits(value = '') {
    return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

/**
 * نرمال‌سازی شماره موبایل برای پشت صحنه (بک‌اند):
 * - حتی اگر کاربر بدون صفر وارد کند (9909414696)، در پشت صحنه "09909414696" خوانده می‌شود.
 * - پیش‌شماره +98 یا 0098 را نیز به صفر تبدیل می‌کند.
 */
function normalizeIranPhone(rawValue = '') {
    let digits = toEnglishDigits(rawValue).replace(/\D/g, '');

    if (digits.startsWith('0098')) {
        digits = '0' + digits.slice(4);
    } else if (digits.startsWith('98') && digits.length >= 12) {
        digits = '0' + digits.slice(2);
    } else if (digits.startsWith('9') && digits.length === 10) {
        digits = '0' + digits;
    }

    return {
        valid: /^09\d{9}$/.test(digits),
        normalized: digits, // همیشه انگلیسی با صفر اول: 09909414696
    };
}

/**
- فرمت کردن شماره برای نمایش روی صفحه با ارقام فارسی:
- پترن استاندارد ۴ رقم چپ، ۳ رقم وسط، ۴ رقم آخر: ۰۹۹۰ ۹۴۱ ۴۶۹۶
 */
function formatIranPhoneDisplay(rawValue = '') {
    let digits = toEnglishDigits(rawValue).replace(/\D/g, '');

    if (digits.startsWith('0098')) {
        digits = '0' + digits.slice(4);
    } else if (digits.startsWith('98') && digits.length > 10) {
        digits = '0' + digits.slice(2);
    }

    // به محض اینکه کاربر با 9 شروع به تایپ کرد، همان لحظه 0 اولش اضافه شود
    if (digits.startsWith('9')) {
        digits = '0' + digits;
    }

    // حالت استاندارد ۱۱ رقمی (شروع با صفر): ۴ رقم - ۳ رقم - ۴ رقم
    digits = digits.slice(0, 11);
    const part1 = digits.slice(0, 4);
    const part2 = digits.slice(4, 7);
    const part3 = digits.slice(7, 11);
    return toPersianDigits([part1, part2, part3].filter(Boolean).join(' '));
}
/** اتصال فرمت زنده فارسی به تمام فیلدهای شماره موبایل صفحه */
function initPhoneInputs() {
    document.querySelectorAll('[data-phone-input]').forEach((input) => {
        // حین تایپ: تبدیل فوری اعداد انگلیسی به فارسی + اضافه کردن خودکار صفر + فاصله‌گذاری
        input.addEventListener('input', () => {
            input.value = formatIranPhoneDisplay(input.value, true);
        });

        // هنگام خروج از فیلد: اطمینان از کامل بودن فرمت شماره
        input.addEventListener('blur', () => {
            if (!input.value.trim()) return;
            input.value = formatIranPhoneDisplay(input.value, true);
        });
    });
}
// ==========================================================================
// ۴. اعتبارسنجی نام (پشتیبانی همزمان از فارسی و انگلیسی) و نمایش پیام‌ها
// ==========================================================================
/** پذیرش حروف فارسی، حروف انگلیسی، فاصله و نیم‌فاصله (بدون عدد و علائم خاص) */
function isValidFullName(name = '') {
    const clean = name.trim();
    return /^[A-Za-z\u0621-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC\u200C\s]{2,60}$/.test(clean);
}

/** اعتبارسنجی ایمیل استاندارد */
function isValidEmail(email = '') {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** نمایش پیام خطا یا موفقیت داخل فرم مشخص */
function showFormMessage(form, text = '', type = 'error') {
    const box = form?.querySelector('.auth-msg');
    if (!box) return;
    box.className = 'auth-msg';
    box.textContent = text;
    if (text) {
        box.classList.add(type === 'success' ? 'is-success' : 'is-error');
    }
}

// ==========================================================================
// ۵. جابه‌جایی بین نماها (Views)، تب‌های موبایل/ایمیل و آیکون چشم رمز
// ==========================================================================
/** نمایش یک نمای خاص و مخفی کردن بقیه نماها + به‌روزرسانی عنوان صفحه (SEO/UX) */
function showView(viewId) {
    document.querySelectorAll('.auth-view').forEach((section) => {
        const isTarget = section.id === viewId;
        section.hidden = !isTarget;
        if (isTarget) {
            authState.currentView = viewId;
            if (section.dataset.title) document.title = section.dataset.title;
            // پاک کردن پیام‌های خطای قدیمی هنگام ورود به نمای جدید
            const form = section.querySelector('form');
            if (form) showFormMessage(form, '');
        }
    });
}

/** تغییر حالت بین موبایل و ایمیل (در فرم ورود یا فراموشی رمز) */
function switchContactMode({ prefix, mode }) {
    const phoneGroup = document.getElementById(`${prefix}PhoneGroup`);
    const emailGroup = document.getElementById(`${prefix}EmailGroup`);
    const phoneInput = document.getElementById(`${prefix}Phone`);
    const emailInput = document.getElementById(`${prefix}Email`);
    const isPhone = mode === 'phone';

    if (phoneGroup) phoneGroup.hidden = !isPhone;
    if (emailGroup) emailGroup.hidden = isPhone;

    if (phoneInput) {
        phoneInput.disabled = !isPhone;
        phoneInput.required = isPhone;
    }
    if (emailInput) {
        emailInput.disabled = isPhone;
        emailInput.required = !isPhone;
    }

    // دکمه «ورود با کد یکبارمصرف» فقط در حالت موبایل نمایش داده شود
    if (prefix === 'login') {
        authState.loginMode = mode;
        const otpBtn = document.getElementById('loginWithOtpBtn');
        if (otpBtn) otpBtn.hidden = !isPhone;
    } else if (prefix === 'forgot') {
        authState.forgotMode = mode;
    }

    document.querySelectorAll(`[data-${prefix}-mode]`).forEach((btn) => {
        const active = btn.dataset[`${prefix}Mode`] === mode;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
    });
}

/** فعال‌سازی دکمه چشم نمایش/مخفی‌سازی رمز عبور در همه فرم‌ها */
const EYE_OPEN_SVG = `<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const EYE_CLOSED_SVG = `<svg viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

function initPasswordToggles() {
    document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
        const input = document.getElementById(btn.dataset.togglePassword);
        if (!input) return;

        btn.innerHTML = EYE_OPEN_SVG;

        input.addEventListener('input', () => {
            const hasValue = input.value.length > 0;
            btn.style.display = hasValue ? 'inline-flex' : 'none';
            if (!hasValue) {
                input.type = 'password';
                btn.innerHTML = EYE_OPEN_SVG;
            }
        });

        btn.addEventListener('click', () => {
            const isHidden = input.type === 'password';
            input.type = isHidden ? 'text' : 'password';
            btn.innerHTML = isHidden ? EYE_CLOSED_SVG : EYE_OPEN_SVG;
            btn.setAttribute('aria-label', isHidden ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور');
        });
    });
}

// ==========================================================================
// ۶. مدیریت صفحه کد یکبارمصرف (OTP)، خانه‌های بصری و تایمر معکوس
// ==========================================================================
/** به‌روزرسانی ۶ خانه بصری با ارقام فارسی */
function renderOtpSlots() {
    const realInput = document.getElementById('otpCodeInput');
    const slots = document.querySelectorAll('#otpSlots .auth-otp-slot');
    if (!realInput || !slots.length) return;

    const digits = toEnglishDigits(realInput.value).replace(/\D/g, '').slice(0, OTP_LENGTH);
    realInput.value = digits;

    const isFocused = document.activeElement === realInput;
    const activeIndex = Math.min(digits.length, OTP_LENGTH - 1);

    slots.forEach((slot, index) => {
        const char = digits[index] || '';
        slot.textContent = char ? toPersianDigits(char) : '';
        slot.classList.toggle('is-filled', Boolean(char));
        slot.classList.toggle('is-active', isFocused && index === activeIndex);
    });
}

/** شروع تایمر معکوس ارسال مجدد کد (نمایش با ارقام فارسی) */
function startOtpTimer(seconds = OTP_SECONDS) {
    clearInterval(authState.timerInterval);
    authState.remainingSeconds = seconds;

    const timerText = document.getElementById('otpTimerText');
    const resendBtn = document.getElementById('resendOtpBtn');

    function updateUi() {
        const mins = String(Math.floor(authState.remainingSeconds / 60)).padStart(2, '0');
        const secs = String(authState.remainingSeconds % 60).padStart(2, '0');
        if (timerText) {
            timerText.textContent =
                authState.remainingSeconds > 0
                    ? `ارسال مجدد تا ${toPersianDigits(`${mins}:${secs}`)}`
                    : 'کد را دریافت نکردید؟';
        }
        if (resendBtn) {
            resendBtn.disabled = authState.remainingSeconds > 0;
        }
    }

    updateUi();
    authState.timerInterval = setInterval(() => {
        authState.remainingSeconds -= 1;
        if (authState.remainingSeconds <= 0) {
            authState.remainingSeconds = 0;
            clearInterval(authState.timerInterval);
        }
        updateUi();
    }, 1000);
}

/** باز کردن نمای OTP برای یک شماره موبایل نرمال‌شده */
function openOtpView(normalizedPhone, purpose = 'login') {
    authState.pendingPhone = normalizedPhone;
    authState.otpPurpose = purpose;

    const phoneLabel = document.getElementById('otpTargetPhone');
    if (phoneLabel) {
        phoneLabel.textContent = formatIranPhoneDisplay(normalizedPhone, true);
    }

    const otpInput = document.getElementById('otpCodeInput');
    if (otpInput) otpInput.value = '';
    renderOtpSlots();

    showView('otpView');
    startOtpTimer(OTP_SECONDS);
    otpInput?.focus();
}

function initOtpControls() {
    const otpInput = document.getElementById('otpCodeInput');
    if (otpInput) {
        otpInput.addEventListener('input', renderOtpSlots);
        otpInput.addEventListener('focus', renderOtpSlots);
        otpInput.addEventListener('blur', renderOtpSlots);
    }

    // رفتن به صفحه ویرایش شماره موبایل
    document.getElementById('goToEditPhoneBtn')?.addEventListener('click', () => {
        const editInput = document.getElementById('editPhoneInput');
        if (editInput) {
            editInput.value = formatIranPhoneDisplay(authState.pendingPhone, true);
        }
        showView('editPhoneView');
        editInput?.focus();
    });

    // انصراف از ویرایش شماره و بازگشت به OTP
    document.getElementById('cancelEditPhoneBtn')?.addEventListener('click', () => {
        showView('otpView');
        document.getElementById('otpCodeInput')?.focus();
    });

    // ارسال مجدد کد تایید
    document.getElementById('resendOtpBtn')?.addEventListener('click', async () => {
        const form = document.getElementById('otpForm');
        const res = await requestOtpFromServer(authState.pendingPhone, authState.otpPurpose);
        if (!res.ok) {
            showFormMessage(form, res.error, 'error');
            return;
        }
        showFormMessage(form, 'کد تایید جدید ارسال شد.', 'success');
        startOtpTimer(OTP_SECONDS);
    });
}

// ==========================================================================
// ۷. ارتباط امن با بک‌اند FastAPI و مدیریت فرم‌ها (با جلوگیری از ارسال تکراری)
// ==========================================================================
/** تابع کمکی یکپارچه برای درخواست POST به سرور (Tolerant Reader) */
async function postJson(endpoint, payload) {
    if (DEMO_MODE) {
        await new Promise((r) => setTimeout(r, 450));
        return {
            ok: true,
            data: {
                access_token: 'demo-token-odysseus',
                user: { id: 1, name: payload.full_name || 'کاربر اودیسئوس', identifier: payload.identifier || payload.phone, role: 'user' },
            },
        };
    }

    try {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            return { ok: false, error: data?.detail || 'درخواست با خطا مواجه شد.' };
        }
        return { ok: true, data };
    } catch {
        return { ok: false, error: 'ارتباط با سرور برقرار نشد. مطمئن شوید سرور پایتون روشن است.' };
    }
}

/** درخواست ارسال کد یکبارمصرف به سرور */
async function requestOtpFromServer(normalizedPhone, purpose) {
    return postJson('/api/auth/send-otp', { phone: normalizedPhone, purpose });
}

/** ذخیره نشست کاربر و انتقال به داشبورد (index.html) */
function saveSessionAndRedirect(data, fallbackIdentifier) {
    const token = data?.access_token;
    if (!token) return false;

    const userObj = {
        id: data?.user?.id ?? null,
        name: data?.user?.name || fallbackIdentifier,
        identifier: data?.user?.identifier || fallbackIdentifier,
        role: data?.user?.role || 'user',
    };

    localStorage.setItem('odysseus_token', token);
    localStorage.setItem('access_token', token);
    localStorage.setItem('odysseus_user', JSON.stringify(userObj));
    window.location.href = 'index.html';
    return true;
}

/** قفل کردن دکمه حین ارسال درخواست برای جلوگیری از ارسال تکراری */
async function runWithSubmitLock(button, loadingText, task) {
    if (authState.isSubmitting) return;
    authState.isSubmitting = true;
    const originalText = button?.textContent || '';
    if (button) {
        button.disabled = true;
        button.textContent = loadingText;
    }
    try {
        await task();
    } finally {
        authState.isSubmitting = false;
        if (button) {
            button.disabled = false;
            button.textContent = originalText;
        }
    }
}

/** اتصال رویدادهای تمام فرم‌ها */
function initForms() {
    // ۱. فرم ورود با رمز عبور
    const loginForm = document.getElementById('loginForm');
    loginForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        const submitBtn = loginForm.querySelector('button[type="submit"]');
        const password = document.getElementById('loginPassword').value;
        const remember = document.getElementById('loginRemember').checked;
        let identifier = '';

        if (authState.loginMode === 'phone') {
            const phoneCheck = normalizeIranPhone(document.getElementById('loginPhone').value);
            if (!phoneCheck.valid) {
                showFormMessage(loginForm, 'شماره موبایل معتبر وارد کنید (مثلاً ۰۹۹۰ ۹۴۱ ۴۶۹۶).');
                return;
            }
            identifier = phoneCheck.normalized; // پشت صحنه با صفر اول: 09909414696
        } else {
            const email = document.getElementById('loginEmail').value.trim();
            if (!isValidEmail(email)) {
                showFormMessage(loginForm, 'لطفاً یک آدرس ایمیل معتبر وارد کنید.');
                return;
            }
            identifier = email;
        }

        if (!password) {
            showFormMessage(loginForm, 'لطفاً رمز عبور را وارد کنید.');
            return;
        }

        runWithSubmitLock(submitBtn, 'در حال ورود...', async () => {
            showFormMessage(loginForm, '');
            const res = await postJson('/api/auth/login', { identifier, password, remember });
            if (!res.ok) {
                showFormMessage(loginForm, res.error);
                return;
            }
            showFormMessage(loginForm, 'ورود موفق! در حال انتقال به داشبورد...', 'success');
            saveSessionAndRedirect(res.data, identifier);
        });
    });

    // ۱-ب. دکمه «ورود سریع با کد یکبارمصرف»
    const loginOtpBtn = document.getElementById('loginWithOtpBtn');
    loginOtpBtn?.addEventListener('click', () => {
        const phoneCheck = normalizeIranPhone(document.getElementById('loginPhone').value);
        if (!phoneCheck.valid) {
            showFormMessage(loginForm, 'ابتدا شماره موبایل معتبر را وارد کنید (مثلاً ۰۹۹۰ ۹۴۱ ۴۶۹۶).');
            document.getElementById('loginPhone')?.focus();
            return;
        }
        runWithSubmitLock(loginOtpBtn, 'در حال ارسال کد...', async () => {
            showFormMessage(loginForm, '');
            const res = await requestOtpFromServer(phoneCheck.normalized, 'login');
            if (!res.ok) {
                showFormMessage(loginForm, res.error);
                return;
            }
            openOtpView(phoneCheck.normalized, 'login');
        });
    });

    // ۲. فرم ثبت‌نام (پشتیبانی نام فارسی و انگلیسی + ارسال به OTP)
    const registerForm = document.getElementById('registerForm');
    registerForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        const submitBtn = registerForm.querySelector('button[type="submit"]');
        const fullName = document.getElementById('regName').value.trim();
        const phoneCheck = normalizeIranPhone(document.getElementById('regPhone').value);
        const email = document.getElementById('regEmail').value.trim();
        const password = document.getElementById('regPassword').value;
        const confirmPw = document.getElementById('regPasswordConfirm').value;

        if (!isValidFullName(fullName)) {
            showFormMessage(registerForm, 'نام و نام خانوادگی باید حداقل ۲ حرف فارسی یا انگلیسی باشد (بدون عدد).');
            return;
        }
        if (!phoneCheck.valid) {
            showFormMessage(registerForm, 'شماره موبایل معتبر وارد کنید (مثلاً ۰۹۹۰ ۹۴۱ ۴۶۹۶).');
            return;
        }
        if (email && !isValidEmail(email)) {
            showFormMessage(registerForm, 'فرمت ایمیل واردشده معتبر نیست.');
            return;
        }
        if (password.length < 8) {
            showFormMessage(registerForm, 'رمز عبور باید حداقل ۸ کاراکتر باشد.');
            return;
        }
        if (password !== confirmPw) {
            showFormMessage(registerForm, 'رمز عبور و تکرار آن یکسان نیستند.');
            return;
        }

        runWithSubmitLock(submitBtn, 'در حال ایجاد حساب...', async () => {
            showFormMessage(registerForm, '');
            const payload = {
                full_name: fullName,
                identifier: phoneCheck.normalized, // همیشه 09xxxxxxxxx
                phone: phoneCheck.normalized,
                email: email || null,
                password,
            };
            const res = await postJson('/api/auth/register', payload);
            if (!res.ok) {
                showFormMessage(registerForm, res.error);
                return;
            }
            // انتقال مستقیم به صفحه تایید کد یکبارمصرف
            openOtpView(phoneCheck.normalized, 'register');
        });
    });

    // ۳. فرم فراموشی رمز عبور
    const forgotForm = document.getElementById('forgotForm');
    forgotForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        const submitBtn = forgotForm.querySelector('button[type="submit"]');

        if (authState.forgotMode === 'phone') {
            const phoneCheck = normalizeIranPhone(document.getElementById('forgotPhone').value);
            if (!phoneCheck.valid) {
                showFormMessage(forgotForm, 'شماره موبایل معتبر وارد کنید.');
                return;
            }
            runWithSubmitLock(submitBtn, 'در حال ارسال کد...', async () => {
                const res = await requestOtpFromServer(phoneCheck.normalized, 'reset');
                if (!res.ok) {
                    showFormMessage(forgotForm, res.error);
                    return;
                }
                openOtpView(phoneCheck.normalized, 'reset');
            });
            return;
        }

        const email = document.getElementById('forgotEmail').value.trim();
        if (!isValidEmail(email)) {
            showFormMessage(forgotForm, 'آدرس ایمیل معتبر وارد کنید.');
            return;
        }
        runWithSubmitLock(submitBtn, 'در حال ارسال لینک...', async () => {
            const res = await postJson('/api/auth/forgot-password', { identifier: email });
            if (!res.ok) {
                showFormMessage(forgotForm, res.error);
                return;
            }
            showView('forgotDoneView');
        });
    });

    // ۴. فرم تایید کد یکبارمصرف (OTP)
    const otpForm = document.getElementById('otpForm');
    otpForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        const submitBtn = otpForm.querySelector('button[type="submit"]');
        const code = toEnglishDigits(document.getElementById('otpCodeInput').value).replace(/\D/g, '');

        if (code.length !== OTP_LENGTH) {
            showFormMessage(otpForm, `لطفاً کد تایید ${toPersianDigits(OTP_LENGTH)} رقمی را کامل وارد کنید.`);
            return;
        }

        runWithSubmitLock(submitBtn, 'در حال بررسی کد...', async () => {
            showFormMessage(otpForm, '');
            const res = await postJson('/api/auth/verify-otp', {
                phone: authState.pendingPhone,
                code, // ارقام انگلیسی استاندارد برای بک‌اند
                purpose: authState.otpPurpose,
            });
            if (!res.ok) {
                showFormMessage(otpForm, res.error);
                return;
            }
            showFormMessage(otpForm, 'کد تایید شد! در حال انتقال...', 'success');
            if (!saveSessionAndRedirect(res.data, authState.pendingPhone)) {
                setTimeout(() => showView('loginView'), 1200);
            }
        });
    });

    // ۵. فرم ویرایش شماره موبایل
    const editPhoneForm = document.getElementById('editPhoneForm');
    editPhoneForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        const submitBtn = editPhoneForm.querySelector('button[type="submit"]');
        const phoneCheck = normalizeIranPhone(document.getElementById('editPhoneInput').value);

        if (!phoneCheck.valid) {
            showFormMessage(editPhoneForm, 'شماره موبایل جدید معتبر نیست (مثلاً ۰۹۹۰ ۹۴۱ ۴۶۹۶).');
            return;
        }

        runWithSubmitLock(submitBtn, 'در حال ارسال کد جدید...', async () => {
            showFormMessage(editPhoneForm, '');
            const res = await requestOtpFromServer(phoneCheck.normalized, authState.otpPurpose);
            if (!res.ok) {
                showFormMessage(editPhoneForm, res.error);
                return;
            }
            openOtpView(phoneCheck.normalized, authState.otpPurpose);
        });
    });
}

// ==========================================================================
// ۸. نقطه شروع برنامه (Initialization)
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initPhoneInputs();
    initPasswordToggles();
    initOtpControls();
    initForms();

    // اتصال دکمه‌های جابه‌جایی بین نماها
    document.querySelectorAll('[data-show]').forEach((el) => {
        el.addEventListener('click', (e) => {
            e.preventDefault();
            showView(el.dataset.show);
        });
    });

    // اتصال تب‌های موبایل/ایمیل در فرم ورود و فراموشی رمز
    document.querySelectorAll('[data-login-mode]').forEach((btn) => {
        btn.addEventListener('click', () => switchContactMode({ prefix: 'login', mode: btn.dataset.loginMode }));
    });
    document.querySelectorAll('[data-forgot-mode]').forEach((btn) => {
        btn.addEventListener('click', () => switchContactMode({ prefix: 'forgot', mode: btn.dataset.forgotMode }));
    });

    // نمایش هشدار انقضای نشست در صورت وجود ?expired=1
    const params = new URLSearchParams(window.location.search);
    if (params.get('expired') === '1') {
        const alertBox = document.getElementById('sessionAlert');
        if (alertBox) alertBox.hidden = false;
        showView('forgotView');
    }
    document.getElementById('closeSessionAlertBtn')?.addEventListener('click', () => {
        document.getElementById('sessionAlert').hidden = true;
    });
});