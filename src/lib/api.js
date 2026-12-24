import { onMounted, onUnmounted, ref } from 'vue'

export async function api(method, path, body) {
  // 静态演示版没有后台，接口在浏览器里跑；正式打包时这一行会被去掉
  if (import.meta.env.MODE === 'demo') return (await import('../demo/backend.js')).call(method, path, body)
  let res
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: method === 'GET' ? {} : { 'content-type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    })
  } catch {
    throw new Error('连不上服务器，请检查网络后再试')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error ?? '服务器出了点问题，请稍后再试'), { status: res.status })
  return data
}

/** 打开页面时读数据；切回这个标签页时再读一次（可能隔天了，或者在别的设备上改过）。 */
export function useData(path) {
  const data = ref(null)
  const error = ref('')
  async function reload() {
    try {
      data.value = await api('GET', path)
      error.value = ''
    } catch (err) {
      error.value = err.message
    }
  }
  const onVisible = () => document.visibilityState === 'visible' && reload()
  onMounted(() => {
    reload()
    document.addEventListener('visibilitychange', onVisible)
  })
  onUnmounted(() => document.removeEventListener('visibilitychange', onVisible))
  return { data, error, reload }
}

/** 防重复点击的提交：执行期间 busy 为 true，出错时把提示放进 error。 */
export function useAction() {
  const busy = ref(false)
  const error = ref('')
  async function run(fn) {
    if (busy.value) return false
    busy.value = true
    error.value = ''
    try {
      await fn()
      return true
    } catch (err) {
      error.value = err.message
      return false
    } finally {
      busy.value = false
    }
  }
  return { busy, error, run }
}
