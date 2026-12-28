import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import type { z } from 'zod';
import { TextField } from '../components/common/TextField';
import { useAuth } from '../features/auth/useAuth';
import { signupSchema } from '../features/auth/schemas';
import { applyServerError } from '../features/auth/formErrors';
import { safeNext } from '../lib/safeRedirect';

type In = z.input<typeof signupSchema>;
type Out = z.output<typeof signupSchema>;

export default function SignupPage() {
  const { user, signup } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'), '/my-account');
  const [formError, setFormError] = useState('');
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<In, unknown, Out>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  if (user) return <Navigate to={next} replace />;

  const onSubmit = handleSubmit(async ({ name, email, password }) => {
    setFormError('');
    try {
      await signup({ name, email, password });
      navigate(next, { replace: true });
    } catch (err) {
      setFormError(applyServerError(err, setError, ['name', 'email', 'password']));
    }
  });

  return (
    <div className="card narrow">
      <h1>Create your account</h1>
      <form onSubmit={onSubmit} noValidate>
        {formError && <p className="banner error" role="alert">{formError}</p>}
        <TextField label="Full name" autoComplete="name" error={errors.name?.message} {...register('name')} />
        <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <TextField label="Password" type="password" autoComplete="new-password" hint="At least 10 characters, with a letter and a number." error={errors.password?.message} {...register('password')} />
        <TextField label="Confirm password" type="password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        <button className="btn block" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="links"><span>Already have an account? <Link to="/login">Sign in</Link></span></p>
    </div>
  );
}
