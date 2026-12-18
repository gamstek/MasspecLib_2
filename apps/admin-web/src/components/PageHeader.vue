<script setup lang="ts">
defineProps<{ title: string; description?: string; headingId?: string }>();
</script>
<template>
  <header class="page-heading">
    <div>
      <h1 :id="headingId">{{ title }}</h1>
      <p v-if="description">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="toolbar"><slot /></div>
  </header>
</template>
<style scoped>
.page-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 20px;
}
h1 {
  margin: 0;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
p {
  margin: 6px 0 0;
  color: var(--muted);
}
</style>
