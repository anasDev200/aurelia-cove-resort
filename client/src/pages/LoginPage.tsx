import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import type { z } from 'zod';
import { TextField } from '../components/common/TextField';
import { useAuth } from '../features/auth/useAuth';
import { loginSchema } from '../features/auth/schemas';
import { applyServerError } from '../features/auth/formErrors';
import { safeNext } from '../lib/safeRedirect';

type In = z.input<typeof loginSchema>;
type Out = z.output<typeof loginSchema>;

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'), '/my-account');
  const [formError, setFormError] = useState('');
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<In, unknown, Out>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  if (user) return <Navigate to={next} replace />;

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await login(values);
      navigate(next, { replace: true });
    } catch (err) {
      setFormError(applyServerError(err, setError, ['email', 'password']));
    }
  });

  return (
    <div className="card narrow">
      <h1>Sign in</h1>
      <form onSubmit={onSubmit} noValidate>
        {formError && <p className="banner error" role="alert">{formError}</p>}
        <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <TextField label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...register('password')} />
        <button className="btn block" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="links">
        <Link to="/forgot-password">Forgot your password?</Link>
        <span>New here? <Link to={`/signup${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link></span>
      </p>
    </div>
  );
}
