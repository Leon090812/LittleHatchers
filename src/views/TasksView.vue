<script setup>
import { computed, ref } from 'vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import TaskDialog from '../components/TaskDialog.vue'
import { api, useData } from '../lib/api.js'
import { isPhone } from '../lib/screen.js'
import { timeText } from '../lib/time.js'

const { data, error, reload } = useData('/tasks')
const picked = ref('') // 空表示今天
const day = computed({
  get: () => picked.value || data.value.today,
  set: (v) => (picked.value = v === data.value.today ? '' : v),
})
const isToday = computed(() => day.value === data.value.today)
const editing = ref(null) // { task }
const removing = ref(null)

const rows = computed(() => data.value.children.map((c) => {
  const done = c.completions.filter((t) => t.date === day.value)
  const extras = c.extras.filter((t) => t.date === day.value)
  // 只有今天能列出“还没做”的，过去的日子当时有哪些任务没有存
  const todo = isToday.value ? data.value.phase.tasks.filter((t) => c.taskIds.includes(t.id) && !done.some((d) => d.taskId === t.id)) : []
  return { ...c, done: [...done, ...extras], count: done.length, todo, points: [...done, ...extras].reduce((n, t) => n + t.points, 0) }
}))
const doneCount = (t) => data.value.children.filter((c) => c.completions.some((d) => d.taskId === t.id && d.date === day.value)).length
const total = (t) => data.value.children.filter((c) => c.taskIds.includes(t.id)).length
const audience = (t) => (t.childIds ? data.value.children.filter((c) => t.childIds.includes(c.id)).map((c) => c.nickname).join('、') || '指定的小朋友不在这个阶段' : '所有小朋友')

const path = (id = '') => `/phases/${data.value.phase.id}/tasks${id && `/${id}`}`
const save = async ({ id, ...task }) => (data.value = await api(id ? 'PATCH' : 'POST', path(id), task))
const remove = async () => (data.value = await api('DELETE', path(removing.value.id)))
</script>

<template>
  <main class="page narrow">
    <div class="between"><h1 class="title" :class="{ sr: isPhone }">任务</h1><button v-if="data?.phase" type="button" class="btn btn-main" @click="editing = { task: null }">发布任务</button></div>
    <p v-if="error" class="error" role="alert">{{ error }} <button type="button" class="btn" @click="reload">重试</button></p>
    <section v-if="data && !data.phase" class="panel empty"><p class="soft">任务跟着阶段走。先新建并开始一个阶段，再在这里发布任务。</p><RouterLink to="/phases" class="btn btn-main">去看阶段</RouterLink></section>

    <template v-else-if="data">
      <section class="panel stack">
        <h2 class="subtitle">「{{ data.phase.name }}」的每日任务</h2>
        <p v-if="!data.phase.tasks.length" class="soft">还没有任务，发布一个吧。</p>
        <ul>
          <li v-for="t in data.phase.tasks" :key="t.id" class="task">
            <span class="grow"><b class="name">{{ t.title }}</b> <b class="plus">+{{ t.points }}</b><br /><small class="soft">{{ t.confirmBy }}确认 · {{ audience(t) }}<template v-if="isToday"> · 今天 {{ doneCount(t) }} / {{ total(t) }} 完成</template></small></span>
            <button type="button" class="btn" :aria-label="`修改任务：${t.title}`" @click="editing = { task: t }">修改</button>
            <button type="button" class="btn" :aria-label="`删除任务：${t.title}`" @click="removing = t">删除</button>
          </li>
        </ul>
      </section>

      <div class="between wrap"><h2 class="subtitle">完成情况</h2><input v-model="day" class="input date" type="date" required :max="data.today" aria-label="查看哪一天" /></div>
      <ul class="grid">
        <li v-for="c in rows" :key="c.id" class="panel stack">
          <div class="between"><RouterLink :to="`/children/${c.id}`" class="name kid">{{ c.nickname }}</RouterLink><span class="small soft">完成 {{ c.count }}<template v-if="isToday"> / {{ c.count + c.todo.length }}</template> · 得 {{ c.points }} 分</span></div>
          <ul v-if="c.done.length || c.todo.length">
            <li v-for="t in c.done" :key="t.id" class="item"><span class="state ok">已完成</span><span class="grow name-text">{{ t.title }}</span><time class="soft small">{{ timeText(t.createdAt) }}</time><b class="plus">+{{ t.points }}</b></li>
            <li v-for="t in c.todo" :key="t.id" class="item"><span class="state soft">未完成</span><span class="grow name-text">{{ t.title }}</span></li>
          </ul>
          <p v-else class="soft small">这一天没有完成记录</p>
        </li>
      </ul>
    </template>

    <TaskDialog v-if="editing" :task="editing.task" :children="data.children" :cap="data.dailyPointsCap" :save="save" @close="editing = null" />
    <ConfirmDialog v-if="removing" title="删除这个任务？" action="删除" :confirm="remove" @close="removing = null"><p>「{{ removing.title }}」不会再出现。已有的完成记录和积分都会保留。</p></ConfirmDialog>
  </main>
</template>

<style scoped>
.task { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-top: 1px solid #EDE8DD; }
.plus { color: #8A5200; font-weight: 900; }
.date { width: auto; }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: start; }
.kid { display: inline-flex; align-items: center; min-height: 44px; }
.item { display: flex; align-items: center; gap: 10px; min-height: 34px; }
.name-text { overflow-wrap: anywhere; }
.state { flex: none; width: 48px; font: 700 13px var(--body); }
.ok { color: #2E7D44; }
@media (max-width: 767px) { .grid { grid-template-columns: minmax(0, 1fr); } .task .btn { padding: 0 10px; } }
</style>
