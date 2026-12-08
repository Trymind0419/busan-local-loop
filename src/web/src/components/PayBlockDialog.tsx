"use client";
// 결제 막힘 팝업 (ADR-016). 가게 QR 패널과 관광객 웹 결제 화면이 같이 쓴다.
// 네이티브 <dialog>.showModal(): 바깥 클릭·Tab이 막히고 Esc로 닫힌다. 열릴 때 닫기 버튼으로 포커스를 옮기고, 닫히면 원래 자리로 돌린다.
// 스타일은 pay-block.css에 따로 둔다 (globals.css는 디자인 작업이 다시 그린다).
import { useEffect, useId, useRef } from "react";
import type { BlockCopy } from "@/lib/payBlock";
import "./pay-block.css";

export interface PayBlockAction {
  label: string;
  onClick: () => void;
  testId?: string;
}

export function PayBlockDialog({
  copy,
  onClose,
  actions = [],
  testId = "pay-block-dialog",
}: {
  /** null이면 닫힘 */
  copy: BlockCopy | null;
  onClose: () => void;
  /** 닫기 말고 더 둘 버튼 (예: 영수증 보기, 다시 띄우지 않기) */
  actions?: PayBlockAction[];
  testId?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descId = useId();
  const open = copy !== null;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      try {
        d.showModal();
      } catch {
        d.setAttribute("open", "");
      }
      closeBtn.current?.focus();
    } else if (!open && d.open) {
      d.close();
      returnFocus.current?.focus?.();
      returnFocus.current = null;
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`pb-dialog ${copy?.tone ?? ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      data-testid={testId}
      onCancel={(e) => {
        // Esc: 브라우저가 닫기 전에 상태로 닫는다 (상태와 화면이 어긋나지 않게)
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // 바깥(backdrop) 클릭
      }}
    >
      {copy && (
        <div className="pb-body">
          <div className="pb-head">
            <span className="pb-icon" aria-hidden="true">
              {copy.tone === "bad" ? "!" : "i"}
            </span>
            <h2 id={titleId} className="pb-title">
              {copy.title}
            </h2>
          </div>
          <div id={descId} className="pb-desc">
            {copy.facts && (
              <p className="pb-facts" data-testid={`${testId}-facts`}>
                {copy.facts}
              </p>
            )}
            <p className="pb-action" data-testid={`${testId}-action`}>
              {copy.action}
            </p>
          </div>
          <div className="pb-foot">
            <code className="pb-code">{copy.code}</code>
            <div className="pb-buttons">
              {actions.map((a) => (
                <button key={a.label} type="button" className="btn ghost small" onClick={a.onClick} data-testid={a.testId}>
                  {a.label}
                </button>
              ))}
              <button ref={closeBtn} type="button" className="btn small" onClick={onClose} data-testid={`${testId}-close`}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
