import * as React from "react";

/**
 * 原生 `<dialog>` 模态封装：浏览器原生提供顶层渲染（top layer）、背景 inert、
 * Tab 焦点环绕、Esc 关闭与焦点归还，不再手写 `holdShellInert()` 与 `body.style.overflow`。
 *
 * 额外处理两件事：
 * - **背景点击轻关**：Safari 尚未普遍支持 `closedby="any"`，因此按 pointerdown + pointerup
 *   两次都落在对话盒边界之外才触发关闭（避免拖选文字松手在遮罩上误关）。
 * - **脱离视口/失踪触发源兜底**：若原触发行在关前已被刷新移除，关后焦点退到 `#main`。
 */
export function useModalDialog(
  dialogRef: React.RefObject<HTMLDialogElement | null>,
  open: boolean,
  options?: {
    onDismiss?: () => void;
    canDismiss?: () => boolean;
    canBackdropDismiss?: () => boolean;
    onBlockedCancel?: () => void;
    initialFocusRef?: React.RefObject<HTMLElement | null>;
  },
) {
  const optionsRef = React.useRef(options);
  React.useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const pressedOutsideRef = React.useRef(false);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        optionsRef.current?.initialFocusRef?.current?.focus();
      }
      return;
    }

    if (dialog.open) {
      dialog.close();
      if (!document.activeElement || document.activeElement === document.body) {
        document.getElementById("main")?.focus();
      }
    }
  }, [dialogRef, open]);

  // 组件卸载时兜底关闭，避免残留顶层对话框。
  React.useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [dialogRef]);

  const isOutside = (event: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || event.target !== dialog) {
      pressedOutsideRef.current = false;
      return;
    }
    pressedOutsideRef.current = isOutside(event, dialog);
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    const wasOutside = pressedOutsideRef.current;
    pressedOutsideRef.current = false;
    if (!dialog || !wasOutside || event.target !== dialog) return;
    if (!isOutside(event, dialog)) return;
    if (optionsRef.current?.canBackdropDismiss && !optionsRef.current.canBackdropDismiss()) return;
    if (optionsRef.current?.canDismiss && !optionsRef.current.canDismiss()) return;
    optionsRef.current?.onDismiss?.();
  };

  const onCancel = (event: React.SyntheticEvent<HTMLDialogElement>) => {
    if (optionsRef.current?.canDismiss && !optionsRef.current.canDismiss()) {
      event.preventDefault();
      optionsRef.current.onBlockedCancel?.();
      return;
    }
    // 交由 React 状态控制 close()，让焦点归还与状态同步一致。
    event.preventDefault();
    optionsRef.current?.onDismiss?.();
  };

  return { onPointerDown, onPointerUp, onCancel };
}
