'use client';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { FormField } from '@/components/ui/form-field';

import { IconButton, Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useLoginForm } from '@/features/auth/login/hooks/use-login-form';
import { LanguageSwitcher } from '@/features/i18n/language-switcher';
import { Boxes, Eye, EyeOff, LockKeyhole, Mail, Warehouse } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function LoginForm() {
  const { t } = useTranslation();
  const {
    email,
    password,
    showPassword,
    isSubmitting,
    isSubmitDisabled,
    fieldErrors,
    formError,
    handleEmailChange,
    handlePasswordChange,
    togglePasswordVisibility,
    handleSubmit,
  } = useLoginForm();

  return (
    <main className="min-h-dvh bg-[#F7F9F8] px-4 py-8 text-[#1F2923] sm:py-12">
      <Card className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-[1080px] overflow-hidden rounded-2xl shadow-[0_24px_80px_rgba(24,61,41,0.10)] lg:grid-cols-[0.92fr_1.08fr]">
        <section className="relative hidden overflow-hidden bg-[#1D6949] p-12 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="absolute -right-28 -top-24 size-80 rounded-full border border-white/10" />
          <div className="absolute -bottom-20 -left-24 size-72 rounded-full bg-white/[0.04]" />
          <div className="relative flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-white/15">
              <Warehouse className="size-5" />
            </span>
            <span className="text-2xl font-bold tracking-[-0.04em]">stockflow</span>
          </div>
          <div className="relative">
            <span className="mb-6 grid size-12 place-items-center rounded-xl bg-white/10">
              <Boxes className="size-6" />
            </span>
            <h1 className="max-w-sm text-4xl font-bold leading-[1.15] tracking-[-0.04em]">
              {t('Bảo quản nông sản tươi, đúng lô, đúng hạn.')}
            </h1>
            <p className="mt-5 max-w-sm text-sm leading-6 text-white/70">
              {t(
                'Mini-WMS giúp đội ngũ theo dõi nhập, xuất, tồn kho và hạn sử dụng của từng lô nông sản.'
              )}
            </p>
          </div>
          <p className="relative text-xs text-white/50">
            Stockflow · Agricultural Warehouse Management
          </p>
        </section>

        <section className="flex items-center justify-center px-5 py-8 sm:px-10 lg:px-14 lg:py-12">
          <div className="w-full max-w-[440px]">
            <div className="mb-3 flex justify-end">
              <LanguageSwitcher />
            </div>
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <span className="grid size-9 place-items-center rounded-lg bg-[#21744F] text-white">
                <Warehouse className="size-5" />
              </span>
              <span className="text-xl font-bold tracking-[-0.04em]">
                stock<span className="text-[#21744F]">flow</span>
              </span>
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#21744F]">
              Agricultural Warehouse System
            </p>
            <h2 className="mt-2 text-[28px] font-bold tracking-[-0.03em]">{t('Đăng nhập')}</h2>
            <p className="mt-1 text-sm text-[#77827B]">
              {t('Sử dụng tài khoản được quản trị viên cấp để truy cập hệ thống.')}
            </p>

            <form onSubmit={handleSubmit} className="mt-7 space-y-3" noValidate>
              <FormField className="block" label={<>Email</>}>
                <span className="relative block">
                  <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#8A958E]" />
                  <Input
                    type="email"
                    value={email}
                    onChange={handleEmailChange}
                    autoComplete="email"
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                    placeholder="email@stockflow.vn"
                    className="h-11 pl-10 pr-3 focus:ring-2 focus:ring-[#21744F]/10"
                  />
                </span>
                {fieldErrors.email && (
                  <span id="email-error" className="mt-1.5 block text-xs text-red-600">
                    {fieldErrors.email}
                  </span>
                )}
              </FormField>

              <FormField className="block" label={<>{t('Mật khẩu')}</>}>
                <span className="relative block">
                  <LockKeyhole className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#8A958E]" />
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={handlePasswordChange}
                    autoComplete="current-password"
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                    placeholder="••••••••"
                    className="h-11 pl-10 pr-11 focus:ring-2 focus:ring-[#21744F]/10"
                  />
                  <IconButton
                    tone="neutral"
                    type="button"
                    onClick={togglePasswordVisibility}
                    aria-label={t(showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu')}
                    className="absolute right-2 top-1/2 size-8 -translate-y-1/2"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </IconButton>
                </span>
                {fieldErrors.password && (
                  <span id="password-error" className="mt-1.5 block text-xs text-red-600">
                    {fieldErrors.password}
                  </span>
                )}
              </FormField>

              {formError && <WorkflowFeedback error={formError} />}

              <Button
                variant="primary"
                type="submit"
                disabled={isSubmitDisabled}
                className="h-11 w-full"
              >
                {t(isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập')}
              </Button>
            </form>
          </div>
        </section>
      </Card>
    </main>
  );
}
