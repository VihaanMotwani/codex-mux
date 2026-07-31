import { createApp } from 'vue'
import App from './App.vue'
import CodexTaskView from './CodexTaskView.vue'
import router from './router'
import './style.css'
import { installFeedbackDiagnostics } from './composables/useFeedbackDiagnostics'

console.log('Codex Mux — local task multiplexer')

installFeedbackDiagnostics()

const isTaskView = new URLSearchParams(window.location.search).get('view') === 'task'
createApp(isTaskView ? CodexTaskView : App).use(router).mount('#app')
