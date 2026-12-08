import { cn } from "../../lib/cn";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

interface DialogProps {
  open: boolean;
  onClose?: () => void;
  onOpenChange?: (open: boolean) => void;
  title?: string;
  children: ReactNode;
  className?: string;
}

/** Native modal supplies background inertness and a focus boundary. Keep the
 * existing component contract and visual content; Escape follows the same close. */
export function Dialog({ open, onClose, onOpenChange, title, children, className }: DialogProps) {
  const element=useRef<HTMLDialogElement>(null),titleId=useId();
  const callbacks=useRef({onClose,onOpenChange});callbacks.current={onClose,onOpenChange};
  const close=()=>{callbacks.current.onClose?.();callbacks.current.onOpenChange?.(false);};
  useEffect(()=>{
    if(!open||!element.current)return;
    const dialog=element.current,previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    if(!dialog.open)dialog.showModal();
    return()=>{if(dialog.open)dialog.close();if(previous?.isConnected)previous.focus();};
  },[open]);
  if(!open)return null;
  return (
    <dialog ref={element} aria-labelledby={title?titleId:undefined} aria-label={title?undefined:"Ventana de diálogo"}
      onCancel={event=>{event.preventDefault();close();}}
      tabIndex={-1} onKeyDown={event=>{
        if(event.key!=="Tab"||!element.current)return;
        const nodes=Array.from(element.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')).filter(node=>node.getClientRects().length>0&&node.tabIndex>=0);
        const first=nodes[0],last=nodes[nodes.length-1],active=document.activeElement;
        if(!first){event.preventDefault();element.current.focus();return;}
        if(event.shiftKey&&(active===first||active===element.current)){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&active===last){event.preventDefault();first.focus();}
      }}
      onClick={event=>{if(event.target===element.current)close();}}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-none max-h-[calc(100dvh-2rem)] overflow-auto border-0 bg-transparent p-0 text-inherit backdrop:bg-black/50">
      <div className={cn("dv-dialog relative mx-auto w-full max-w-lg",className)}>
        <div className="dv-card-header flex items-center justify-between gap-3 px-6 py-4">
          {title?<h2 id={titleId} className="text-base font-semibold text-[var(--dv-text)]">{title}</h2>:<span/>}
          <button type="button" onClick={close} aria-label={title?`Cerrar ${title}`:"Cerrar diálogo"}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="px-6 py-4">{children}</div>
      </div>
    </dialog>
  );
}
