<template><div class="toast-root"><div v-for="t in items" :key="t.id" class="toast" :class="t.type" @click="$emit('dismiss', t.id)">{{ t.msg }}</div></div></template>
<script>
export default { name: 'ToastStack', props: { items: { type: Array, required: true } }, emits: ['dismiss'] }
</script>
