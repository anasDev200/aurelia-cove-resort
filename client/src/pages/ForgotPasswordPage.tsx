import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import type { z } from 'zod';
import { TextField } from '../components/common/TextField';
import { forgotPasswordSchema } from '../features/auth/schemas';
import { applyServerError } from '../features/auth/formErrors';
import { api } from '../lib/api';

type In = z.input<typeof forgotPasswordSchema>;
type Out = z.output<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState('');
  const [formError, setFormError] = useState('');
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<In, unknown, Out>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await api('/auth/forgot-password', { method: 'POST', body: values });
      setSentTo(values.email);
    } catch (err) {
      setFormError(applyServerError(err, setError, ['email']));
    }
  });

  if (sentTo) {
    return (
      <div className="card narrow">
        <h1>Check your email</h1>
        <p className="banner ok" role="status">If an account exists for {sentTo}, we have sent a link to reset the password. The link works for a limited time.</p>
        <p>Nothing in your inbox? Check your spam folder, or try again in a few minutes.</p>
        <p className="links"><Link to="/login">Back to sign in</Link></p>
      </div>
    );
  }

  return (
    <div className="card narrow">
      <h1>Reset your password</h1>
      <p>Enter the email you signed up with and we will send you a reset link.</p>
      <form onSubmit={onSubmit} noValidate>
        {formError && <p className="banner error" role="alert">{formError}</p>}
        <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <button className="btn block" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Sending…' : 'Send reset link'}</button>
      </form>
      <p className="links"><Link to="/login">Back to sign in</Link></p>
    </div>
  );
}
