import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useSearchParams } from 'react-router-dom';
import type { z } from 'zod';
import { TextField } from '../components/common/TextField';
import { resetPasswordSchema } from '../features/auth/schemas';
import { applyServerError } from '../features/auth/formErrors';
import { api, ApiError } from '../lib/api';

type In = z.input<typeof resetPasswordSchema>;
type Out = z.output<typeof resetPasswordSchema>;

const TOKEN = /^[a-f0-9]{64}$/;

function InvalidLink() {
  return (
    <div className="card narrow">
      <h1>This link cannot be used</h1>
      <p className="banner error" role="alert">This reset link is invalid or has expired.</p>
      <p className="links"><Link to="/forgot-password">Request a new link</Link></p>
    </div>
  );
}

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [done, setDone] = useState(false);
  const [expired, setExpired] = useState(false);
  const [formError, setFormError] = useState('');
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<In, unknown, Out>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  if (!TOKEN.test(token) || expired) return <InvalidLink />;

  if (done) {
    return (
      <div className="card narrow">
        <h1>Password updated</h1>
        <p className="banner ok" role="status">Your password has been reset. You have been signed out everywhere, so sign in with the new one.</p>
        <p className="links"><Link className="btn" to="/login">Sign in</Link></p>
      </div>
    );
  }

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    setFormError('');
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, newPassword } });
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INVALID_TOKEN') return setExpired(true);
      setFormError(applyServerError(err, setError, ['newPassword']));
    }
  });

  return (
    <div className="card narrow">
      <h1>Choose a new password</h1>
      <form onSubmit={onSubmit} noValidate>
        {formError && <p className="banner error" role="alert">{formError}</p>}
        <TextField label="New password" type="password" autoComplete="new-password" hint="At least 10 characters, with a letter and a number." error={errors.newPassword?.message} {...register('newPassword')} />
        <TextField label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        <button className="btn block" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Reset password'}</button>
      </form>
    </div>
  );
}
