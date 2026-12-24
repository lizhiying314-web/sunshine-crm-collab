import { onMounted, onUnmounted } from 'vue'

/**
 * 统一捕获阶段 Escape 关闭弹窗钩子
 * 配合 AppShell.vue 中 `if (document.querySelector('.modal-backdrop')) return` 的让权机制，
 * 确保子模块内任意弹窗打开时按 Esc 均可立即关闭当前最顶层弹窗。
 */
export function useModalEsc(closers: (() => boolean)[]) {
  function handleKeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape') return
    for (const tryClose of closers) {
      if (tryClose()) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', handleKeydown, true)
  })

  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown, true)
  })
}
