<template>
  <section class="workspace-width workspace-panel sync-strip" aria-label="跨设备同步">
    <div class="sync-strip-head">
      <span class="sync-indicator" :class="{ 'sync-issue': shared.error }" role="status">
        {{ shared.status === 'online' ? '跨设备已同步' : shared.status === 'expired' ? '本场演示已结束' : '正在连接共享演示' }}
      </span>
      <button v-if="merchant && shared.status !== 'expired'" class="work-link" type="button"
        :aria-expanded="open" aria-controls="sync-invites" @click="open = !open">
        {{ open ? '收起邀请链接' : '邀请司机和用户' }}
      </button>
    </div>
    <p v-if="shared.error" class="sync-message" role="alert">{{ shared.error }}</p>
    <template v-if="merchant && shared.status !== 'expired'">
      <p v-if="open" class="sync-message">把链接发到另一台设备即可加入。两类链接只开放各自角色，本场从创建起保留 24 小时。</p>
      <div id="sync-invites" v-show="open" class="sync-invites">
        <div v-for="invite in invites" :key="invite.role" class="sync-invite">
          <label :for="'sync-' + invite.role">{{ invite.label }}邀请链接</label>
          <div class="sync-invite-controls">
            <input :id="'sync-' + invite.role" :value="$sharedDemo.invitation(invite.role)" readonly @focus="$event.target.select()">
            <button class="work-secondary" type="button" @click="copy(invite)">复制{{ invite.label }}链接</button>
            <a class="work-link" :href="$sharedDemo.invitation(invite.role)" target="_blank" rel="noopener noreferrer">打开{{ invite.label }}端</a>
          </div>
        </div>
      </div>
      <p v-if="open && message" class="sync-copy-status" role="status">{{ message }}</p>
    </template>
  </section>
</template>

<script>
export default {
  name: 'SyncPanel',
  data () {
    return {
      open: this.$route.query.share === '1',
      message: '',
      invites: [{ role: 'driver', label: '司机' }, { role: 'customer', label: '用户' }]
    }
  },
  computed: {
    shared () { return this.$sharedDemo.state },
    merchant () { return this.shared.access?.role === 'merchant' }
  },
  methods: {
    async copy (invite) {
      const input = this.$el.querySelector('#sync-' + invite.role)
      try {
        await navigator.clipboard.writeText(input.value)
        this.message = '已复制' + invite.label + '链接。'
      } catch {
        input.focus()
        input.select()
        this.message = '已选中链接，请手动复制。'
      }
    }
  }
}
</script>
