<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import TaskDialog from '../components/TaskDialog.vue'
import { api, useAction, useData } from '../lib/api.js'
import { isPhone } from '../lib/screen.js'

const props = defineProps({ id: { type: String, default: null } })
const router = useRouter()
const { data, error: loadError, reload } = useData('/phases')
const { busy, error, run } = useAction()
const form = reactive({})
const ready = ref(false)
const status = ref('draft')

const copy = (v) => JSON.parse(JSON.stringify(v))
const plusDays = (day, n) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10)
// 只在第一次读到数据时填表，之后刷新数据不覆盖正在填的内容
watch(data, (d) => {
  if (ready.value) return
  const old = props.id && d.phases.find((p) => p.id === props.id)
  if (props.id && (!old || old.status === 'ended')) return router.replace('/phases')
  if (old) {
    status.value = old.status
    Object.assign(form, copy(old))
  } else {
    Object.assign(form, {
      name: '', startDate: d.today, endDate: plusDays(d.today, 41), starterEgg: true, carryOver: true,
      childIds: d.children.map((c) => c.id), ...copy(d.defaults),
    })
  }
  ready.value = true
})
const running = computed(() => status.value === 'active')
const other = computed(() => data.value?.phases.find((p) => p.status === 'active' && p.id !== props.id))
const toggleAll = () => (form.childIds = form.childIds.length === data.value.children.length ? [] : data.value.children.map((c) => c.id))

const editing = ref(null) // { index, task }
async function saveTask(task) {
  if (form.tasks.some((t, i) => i !== editing.value.index && t.title === task.title)) throw new Error('已经有同名的任务了')
  if (editing.value.index == null) form.tasks.push(task)
  else form.tasks[editing.value.index] = task
}
const audience = (t) => (t.childIds ? t.childIds.map((id) => data.value.children.find((c) => c.id === id)?.nickname).filter(Boolean).join('、') : '所有人')

const el = ref(null)
const save = (start) => run(async () => {
  if (!el.value.reportValidity()) return
  await api(props.id ? 'PATCH' : 'POST', props.id ? `/phases/${props.id}` : '/phases', { ...form, start })
  router.push(start || running.value ? '/' : '/phases')
})
</script>

<template>
  <main class="page narrow">
    <div><h1 class="title" :class="{ sr: isPhone }">{{ id ? '修改阶段' : '新建阶段' }}</h1><p class="soft">{{ running ? '阶段进行中也可以加人、改任务，保存后马上生效' : '点「开始阶段」后，首页「孵蛋总览」就会显示所有参与小朋友的孵化槽' }}</p></div>
    <p v-if="loadError" class="error" role="alert">{{ loadError }} <button type="button" class="btn" @click="reload">重试</button></p>

    <form v-if="ready" ref="el" class="stack gap" @submit.prevent="save(!running && !other)">
      <section class="panel fields">
        <label class="field">阶段名称<input v-model="form.name" class="input" type="text" maxlength="30" required autocomplete="off" placeholder="例如：寒假打卡 · 第一阶段" /></label>
        <div class="dates">
          <label class="field grow">开始日期<input v-model="form.startDate" class="input" type="date" required /></label>
          <label class="field grow">结束日期<input v-model="form.endDate" class="input" type="date" required :min="form.startDate" /></label>
        </div>
        <label class="field">每人孵化槽数<input v-model.number="form.maxSlots" class="input num" type="number" inputmode="numeric" min="1" :max="data.limits.slots" required /><small>首页上每人显示几枚蛋；不在槽里的蛋也能养</small></label>
        <label class="field">开一次盲盒需要<input v-model.number="form.boxCost" class="input num" type="number" inputmode="numeric" min="1" max="10000" required /><small>积分</small></label>
        <label class="check"><input v-model="form.starterEgg" type="checkbox" :disabled="running" />开始时每位小朋友送一枚 N 级精灵蛋</label>
        <label class="check"><input v-model="form.carryOver" type="checkbox" :disabled="running" /><span>沿用以前的蛋<br /><small>不勾选的话，以前的蛋只留作记录，不能再成长</small></span></label>
      </section>

      <section class="panel stack">
        <div class="row wrap"><h2 class="subtitle grow">参与的小朋友（{{ form.childIds.length }} / {{ data.children.length }}）</h2><button type="button" class="btn" :disabled="!data.children.length" @click="toggleAll">{{ form.childIds.length === data.children.length ? '全不选' : '全选' }}</button></div>
        <p v-if="!data.children.length" class="soft">还没有登记小朋友，<RouterLink to="/children">先去登记</RouterLink>。</p>
        <div class="chips"><label v-for="c in data.children" :key="c.id" class="pill"><input v-model="form.childIds" type="checkbox" :value="c.id" />{{ c.nickname }}</label></div>
      </section>

      <section class="panel stack">
        <div class="row wrap"><h2 class="subtitle grow">每日任务</h2><button type="button" class="btn" @click="editing = { index: null, task: null }">＋ 添加任务</button></div>
        <p v-if="!form.tasks.length" class="soft">还没有任务。</p>
        <ul>
          <li v-for="(t, i) in form.tasks" :key="t.title" class="task">
            <span class="grow"><b class="name">{{ t.title }}</b><br /><small class="soft">{{ t.confirmBy }}确认 · {{ audience(t) }}</small></span>
            <b class="plus">+{{ t.points }}</b>
            <button type="button" class="btn" :aria-label="`修改任务：${t.title}`" @click="editing = { index: i, task: t }">修改</button>
            <button type="button" class="btn" :aria-label="`删除任务：${t.title}`" @click="form.tasks.splice(i, 1)">删除</button>
          </li>
        </ul>
      </section>

      <p v-if="other" class="soft">「{{ other.name }}」还在进行中，这个阶段可以先存为草稿。</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="foot">
        <template v-if="running"><RouterLink to="/phases" class="btn tall">取消</RouterLink><button type="submit" class="btn btn-main tall" :disabled="busy">保存</button></template>
        <template v-else><button type="button" class="btn tall" :disabled="busy" @click="save(false)">存为草稿</button><button type="button" class="btn btn-main tall" :disabled="busy || !!other" @click="save(true)">开始阶段</button></template>
      </div>
    </form>
    <TaskDialog v-if="editing" :task="editing.task" :children="data.children" :cap="data.limits.points" :save="saveTask" @close="editing = null" />
  </main>
</template>

<style scoped>
.gap { gap: 18px; }
.fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 16px; }
.dates { display: flex; gap: 12px; }
.num { width: 120px; }
.task { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-top: 1px solid #EDE8DD; }
.plus { color: #8A5200; }
.foot { display: flex; justify-content: flex-end; gap: 10px; }
.tall { min-height: 48px; padding: 0 24px; font-size: 15px; }
@media (max-width: 767px) { .fields { grid-template-columns: minmax(0, 1fr); } .foot .btn { flex: 1; } .task .btn { padding: 0 10px; } }
</style>
