import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { TextField } from '../components/common/TextField';
import { useAuth, } from '../features/auth/useAuth';
import type { User } from '../features/auth/AuthContext';
import { changePasswordSchema, profileSchema } from '../features/auth/schemas';
import { applyServerError } from '../features/auth/formErrors';
import { api, ApiError, setCsrfToken } from '../lib/api';

type ProfileIn = z.input<typeof profileSchema>;
type ProfileOut = z.output<typeof profileSchema>;
type PwIn = z.input<typeof changePasswordSchema>;
type PwOut = z.output<typeof changePasswordSchema>;

function ProfileForm({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [formError, setFormError] = useState('');
  const [saved, setSaved] = useState(false);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<ProfileIn, unknown, ProfileOut>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name, phone: user.phone ?? '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    setSaved(false);
    try {
      const res = await api<{ user: User }>('/auth/me', { method: 'PATCH', body: values });
      setUser(res.user);
      setSaved(true);
    } catch (err) {
      setFormError(applyServerError(err, setError, ['name', 'phone']));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby="profile-h">
      <h2 id="profile-h">Profile</h2>
      {formError && <p className="banner error" role="alert">{formError}</p>}
      {saved && <p className="banner ok" role="status">Profile saved.</p>}
      <TextField label="Email" value={user.email} readOnly hint="Your email cannot be changed here." />
      <TextField label="Full name" autoComplete="name" error={errors.name?.message} {...register('name')} />
      <TextField label="Phone (optional)" type="tel" autoComplete="tel" error={errors.phone?.message} {...register('phone')} />
      <button className="btn" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save changes'}</button>
    </form>
  );
}

function PasswordForm() {
  const { refetch } = useAuth();
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState(false);
  const { register, handleSubmit, setError, reset, formState: { errors, isSubmitting } } = useForm<PwIn, unknown, PwOut>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setFormError('');
    setDone(false);
    try {
      const res = await api<{ csrfToken: string }>('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });
      setCsrfToken(res.csrfToken);
      reset();
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return refetch(); // session ended meanwhile
      if (err instanceof ApiError && err.code === 'INVALID_CURRENT_PASSWORD') {
        setError('currentPassword', { type: 'server', message: err.message });
        return;
      }
      setFormError(applyServerError(err, setError, ['currentPassword', 'newPassword']));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby="pw-h">
      <h2 id="pw-h">Change password</h2>
      {formError && <p className="banner error" role="alert">{formError}</p>}
      {done && <p className="banner ok" role="status">Password changed. Other devices have been signed out.</p>}
      <TextField label="Current password" type="password" autoComplete="current-password" error={errors.currentPassword?.message} {...register('currentPassword')} />
      <TextField label="New password" type="password" autoComplete="new-password" hint="At least 10 characters, with a letter and a number." error={errors.newPassword?.message} {...register('newPassword')} />
      <TextField label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
      <button className="btn" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Updating…' : 'Update password'}</button>
    </form>
  );
}

export default function MyAccountPage() {
  const { user } = useAuth();
  if (!user) return null; // ProtectedRoute guarantees a user
  return (
    <div className="card">
      <h1>My account</h1>
      <div className="two-col">
        <ProfileForm user={user} />
        <PasswordForm />
      </div>
    </div>
  );
}
