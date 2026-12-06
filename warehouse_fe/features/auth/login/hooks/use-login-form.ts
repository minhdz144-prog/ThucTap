'use client';

import { useToastError } from '@/hooks/use-toast-error';
import { showToastMessage } from '@/lib/toast-message';
import { HTTP_STATUS, ROUTES } from '@/constants';

import type { LoginFormData } from '@/features/auth/login/schemas/login.schemas';
import { loginSchema } from '@/features/auth/login/schemas/login.schemas';
import { authApi } from '@/features/auth/login/services/auth.service';
import type { ValidationFieldErrors } from '@/lib/validation/validation.package';
import { validateSchema } from '@/lib/validation/validation.package';
import { useAuthStore } from '@/stores/auth.store';
import type { ApiError } from '@/types/api';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useState } from 'react';

const INITIAL_VALUES: LoginFormData = {
  email: '',
  password: '',
};

function getLoginErrorMessage(error: unknown): string {
  if (!axios.isAxiosError<ApiError>(error)) {
    return 'Đã xảy ra lỗi. Vui lòng thử lại.';
  }
  if (!error.response) {
    return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối và thử lại.';
  }
  if (error.response.status === HTTP_STATUS.UNAUTHORIZED) {
    return 'Email hoặc mật khẩu không đúng, hoặc tài khoản hiện không khả dụng.';
  }
  return error.response.data?.message || 'Đăng nhập không thành công. Vui lòng thử lại.';
}

export function useLoginForm() {
  const router = useRouter();
  const setSession = useAuthStore((state) => state.setSession);
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const [values, setValues] = useState<LoginFormData>(INITIAL_VALUES);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ValidationFieldErrors<LoginFormData>>({});
  const [formError, setFormError] = useToastError(null);

  useEffect(() => {
    if (hasHydrated && isAuthenticated && accessToken) {
      router.replace(ROUTES.DASHBOARD);
    }
  }, [accessToken, hasHydrated, isAuthenticated, router]);

  const updateField = useCallback(
    <Field extends keyof LoginFormData>(field: Field, value: LoginFormData[Field]) => {
      setValues((current) => ({ ...current, [field]: value }));
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
      setFormError(null);
    },
    [setFormError]
  );

  const handleEmailChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => updateField('email', event.target.value),
    [updateField]
  );

  const handlePasswordChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => updateField('password', event.target.value),
    [updateField]
  );

  const togglePasswordVisibility = useCallback(() => {
    setShowPassword((visible) => !visible);
  }, []);

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (isSubmitting) return;

      setFormError(null);
      const validation = validateSchema(loginSchema, values);
      if (!validation.success) {
        setFieldErrors(validation.fieldErrors);
        return;
      }

      setFieldErrors({});
      setIsSubmitting(true);
      try {
        const session = await authApi.login(validation.data);
        setSession(session);
        showToastMessage('success', 'Đăng nhập thành công.');
        router.replace(ROUTES.DASHBOARD);
        router.refresh();
      } catch (error) {
        setFormError(getLoginErrorMessage(error));
      } finally {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, router, setFormError, setSession, values]
  );

  return {
    email: values.email,
    password: values.password,
    showPassword,
    isSubmitting,
    isSubmitDisabled: !values.email || !values.password || isSubmitting,
    fieldErrors,
    formError,
    handleEmailChange,
    handlePasswordChange,
    togglePasswordVisibility,
    handleSubmit,
  };
}
