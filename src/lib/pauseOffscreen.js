// 列表里的卡片滚出屏幕后暂停动画
const observer = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) target.classList.toggle('is-paused', !isIntersecting)
})

export const pauseOffscreen = {
  mounted: (el) => observer.observe(el),
  unmounted: (el) => observer.unobserve(el),
}
