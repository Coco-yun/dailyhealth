<template><div v-for="tip in items" :key="tip.id" class="near-tip" :class="{ above: tip.above, fade: tip.fading }" :style="tip.style">{{ tip.msg }}</div></template>
<script>
export default { name: 'NearTips', props: { items: { type: Array, required: true } } }
</script>
