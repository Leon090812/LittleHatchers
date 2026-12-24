import { ref } from 'vue'

const query = window.matchMedia('(max-width: 767px)')
/** 手机布局（< 768px）。 */
export const isPhone = ref(query.matches)
query.addEventListener('change', (e) => (isPhone.value = e.matches))
