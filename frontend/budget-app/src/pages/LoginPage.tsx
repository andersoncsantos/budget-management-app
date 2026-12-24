import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const { login, register, error, clearError, isLoading } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setValidationError(null);

    try {
      if (isLogin) {
        await login({ email, password });
      } else {
        if (password !== confirmPassword) {
          setValidationError('As senhas não coincidem.');
          return;
        }
        await register({ email, password });
      }
      navigate('/');
    } catch {
      // Error is handled by the context
    }
  };

  const activeError = validationError ?? error;

  return (
    <div className="min-h-screen flex items-center justify-center bg-bg-app px-4">
      <div className="max-w-md w-full space-y-8 p-8 bg-bg-card rounded-2xl shadow-md border border-border-default">
        <div>
          <h1 className="mt-2 text-center text-3xl font-extrabold text-text-primary">
            {isLogin ? 'Entrar' : 'Criar conta'}
          </h1>
          <p className="mt-2 text-center text-sm text-text-secondary">
            {isLogin ? 'Ou' : 'Já tem uma conta?'}
            <button
              type="button"
              onClick={() => {
                setIsLogin(!isLogin);
                clearError();
                setValidationError(null);
              }}
              className="font-medium text-primary hover:text-primary-hover ml-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring rounded"
            >
              {isLogin ? 'criar uma nova conta' : 'entrar'}
            </button>
          </p>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="rounded-md shadow-sm -space-y-px">
            <div>
              <label htmlFor="email-address" className="sr-only">
                Endereço de e-mail
              </label>
              <input
                id="email-address"
                name="email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                enterKeyHint="next"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="appearance-none rounded-none relative block w-full px-3 py-2.5 border border-border-default placeholder-text-placeholder text-text-primary rounded-t-md focus:outline-none focus:ring-focus-ring focus:border-focus-ring focus:z-10 sm:text-sm bg-bg-input"
                placeholder="Endereço de e-mail"
              />
            </div>
            <div className="relative">
              <label htmlFor="password" className="sr-only">
                Senha
              </label>
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                enterKeyHint={isLogin ? 'done' : 'next'}
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                aria-invalid={!!validationError}
                aria-describedby={validationError ? 'login-form-error' : undefined}
                className={`appearance-none rounded-none relative block w-full px-3 py-2.5 pr-10 border border-border-default placeholder-text-placeholder text-text-primary focus:outline-none focus:ring-focus-ring focus:border-focus-ring focus:z-10 sm:text-sm bg-bg-input ${
                  isLogin ? 'rounded-b-md' : ''
                }`}
                placeholder="Senha"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute inset-y-0 right-0 z-20 flex items-center px-3 text-text-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring rounded-r-md"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {!isLogin && (
              <div>
                <label htmlFor="confirm-password" className="sr-only">
                  Confirmar senha
                </label>
                <input
                  id="confirm-password"
                  name="confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  enterKeyHint="done"
                  required={!isLogin}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  aria-invalid={!!validationError}
                  aria-describedby={validationError ? 'login-form-error' : undefined}
                  className="appearance-none rounded-none relative block w-full px-3 py-2.5 border border-border-default placeholder-text-placeholder text-text-primary rounded-b-md focus:outline-none focus:ring-focus-ring focus:border-focus-ring focus:z-10 sm:text-sm bg-bg-input"
                  placeholder="Confirmar Senha"
                />
              </div>
            )}
          </div>

          {activeError && (
            <div
              id="login-form-error"
              role="alert"
              className="text-error text-sm text-center font-medium"
            >
              {activeError}
            </div>
          )}

          <div>
            <button
              type="submit"
              disabled={isLoading}
              className="group relative w-full flex justify-center py-2.5 px-4 border border-transparent text-sm font-medium rounded-md text-text-inverse bg-primary hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-focus-ring disabled:opacity-50"
            >
              {isLoading ? 'Carregando...' : isLogin ? 'Entrar' : 'Cadastrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
