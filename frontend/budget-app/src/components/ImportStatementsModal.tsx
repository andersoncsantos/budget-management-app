import { useRef, useState } from 'react';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { Dialog } from '../shared/ui/Dialog';
import { MoneyDisplay } from '../shared/ui/MoneyDisplay';
import { useAuth } from '../context/AuthContext';
import { useImportCreditCardStatements } from '../hooks/useApi';
import type { CreditCardImportResponse } from '../types/api';

interface ImportStatementsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ImportStatementsContent = ({ onClose }: { onClose: () => void }) => {
  const { user } = useAuth();
  const importMutation = useImportCreditCardStatements();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<File[]>([]);
  const [report, setReport] = useState<CreditCardImportResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFilesSelected = (list: FileList | null) => {
    if (!list) return;
    const pdfs = Array.from(list).filter(
      (f) => f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf'
    );
    setFiles((prev) => {
      const existing = new Set(prev.map((f) => `${f.name}-${f.size}`));
      const next = [...prev];
      for (const file of pdfs) {
        const key = `${file.name}-${file.size}`;
        if (!existing.has(key)) {
          next.push(file);
        }
      }
      return next;
    });
    setReport(null);
    setErrorMessage(null);
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleImport = async () => {
    if (!user?.userId || files.length === 0) return;
    setErrorMessage(null);
    try {
      const result = await importMutation.mutateAsync({
        userId: user.userId,
        files,
      });
      setReport(result);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Falha ao importar faturas PDF.'
      );
    }
  };

  const isPending = importMutation.isPending;

  return (
    <div className="space-y-5">
      {!report ? (
        <>
          <div className="relative border-2 border-dashed border-border-default hover:border-primary/60 rounded-2xl p-7 text-center transition-colors bg-bg-input/40">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              aria-label="Selecionar arquivos PDF de faturas de cartão"
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div className="flex flex-col items-center gap-2.5 pointer-events-none">
              <div className="p-3 rounded-full bg-primary-light text-primary">
                <UploadCloud className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-text-primary">
                Clique para enviar ou arraste suas faturas em PDF
              </p>
              <p className="text-xs text-text-muted">
                Emissores suportados: Itaú, Nubank, PicPay e Porto Seguro (múltiplos arquivos permitidos)
              </p>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-bg-error border border-error/30 text-error text-sm"
            >
              {errorMessage}
            </div>
          )}

          {files.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-text-muted">
                <span>
                  {files.length} {files.length === 1 ? 'arquivo selecionado' : 'arquivos selecionados'}
                </span>
                <button
                  type="button"
                  onClick={() => setFiles([])}
                  className="text-primary hover:underline font-medium"
                >
                  Limpar lista
                </button>
              </div>
              <ul className="max-h-48 overflow-y-auto divide-y divide-border-subtle rounded-xl border border-border-default bg-bg-card">
                {files.map((file, idx) => (
                  <li
                    key={`${file.name}-${file.size}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                      <span className="truncate text-text-primary font-medium" title={file.name}>
                        {file.name}
                      </span>
                      <span className="text-text-muted shrink-0 tabular-nums">
                        ({(file.size / 1024).toFixed(0)} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      aria-label={`Remover ${file.name}`}
                      className="p-1 text-text-muted hover:text-error rounded transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-bg-elevated hover:bg-border-hover text-text-secondary transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!user?.userId || files.length === 0 || isPending}
              onClick={handleImport}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-primary hover:bg-primary-hover disabled:bg-text-disabled text-text-inverse transition-colors"
            >
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Processando faturas...
                </>
              ) : (
                <>
                  <UploadCloud className="w-4 h-4" aria-hidden="true" />
                  Importar {files.length > 0 ? `(${files.length})` : ''}
                </>
              )}
            </button>
          </div>
        </>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-bg-success border border-success/30 text-center">
              <CheckCircle2 className="w-5 h-5 text-success mx-auto mb-1" aria-hidden="true" />
              <p className="text-lg font-bold text-success tabular-nums">
                {report.importedStatements}
              </p>
              <p className="text-xs text-success/90">Faturas importadas</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-bg-warning border border-warning/30 text-center">
              <SkipForward className="w-5 h-5 text-warning mx-auto mb-1" aria-hidden="true" />
              <p className="text-lg font-bold text-warning tabular-nums">
                {report.skippedStatements}
              </p>
              <p className="text-xs text-warning/90">Duplicadas</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-bg-error border border-error/30 text-center">
              <AlertCircle className="w-5 h-5 text-error mx-auto mb-1" aria-hidden="true" />
              <p className="text-lg font-bold text-error tabular-nums">{report.failedFiles}</p>
              <p className="text-xs text-error/90">Erros</p>
            </div>
          </div>

          <p className="text-center text-xs text-text-muted">
            {report.importedExpenses} lançamentos importados de {report.totalFiles} arquivo(s).
          </p>

          <ul className="max-h-64 overflow-y-auto divide-y divide-border-subtle rounded-xl border border-border-default bg-bg-card">
            {report.results.map((item, idx) => (
              <li key={`${item.fileName}-${idx}`} className="px-3.5 py-2.5 text-xs space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-text-primary truncate" title={item.fileName}>
                    {item.fileName}
                  </span>
                  <span
                    className={`shrink-0 font-bold uppercase tracking-wide ${
                      item.status === 'IMPORTED'
                        ? 'text-success'
                        : item.status === 'SKIPPED'
                          ? 'text-warning'
                          : 'text-error'
                    }`}
                  >
                    {item.status === 'IMPORTED'
                      ? 'Importada'
                      : item.status === 'SKIPPED'
                        ? 'Ignorada'
                        : 'Erro'}
                  </span>
                </div>
                {item.issuer && (
                  <div className="text-text-muted flex flex-wrap items-center gap-2 tabular-nums">
                    <span>{item.issuer}</span>
                    {item.dueDate && <span>• Venc. {item.dueDate}</span>}
                    {item.totalAmount !== null && (
                      <span>
                        • <MoneyDisplay value={item.totalAmount} />
                      </span>
                    )}
                    {item.status === 'IMPORTED' && <span>• {item.expenseCount} itens</span>}
                  </div>
                )}
                {item.message && (
                  <p className={item.status === 'ERROR' ? 'text-error' : 'text-warning'}>
                    {item.message}
                  </p>
                )}
              </li>
            ))}
          </ul>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setReport(null);
                setFiles([]);
              }}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-bg-elevated hover:bg-border-hover text-text-secondary transition-colors"
            >
              Importar mais
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-primary hover:bg-primary-hover text-text-inverse transition-colors"
            >
              Concluir
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const ImportStatementsModal = ({ isOpen, onClose }: ImportStatementsModalProps) => {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Importar Faturas de Cartão (PDF)"
      description="Envie faturas do Itaú, Nubank, PicPay ou Porto Seguro para processamento automático no servidor."
      maxWidthClass="max-w-xl"
    >
      <ImportStatementsContent key={isOpen ? 'open' : 'closed'} onClose={onClose} />
    </Dialog>
  );
};

export default ImportStatementsModal;
