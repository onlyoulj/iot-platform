Component({
  options: {
    multipleSlots: true,
    styleIsolation: 'apply-shared'
  },
  properties: {
    visible: { type: Boolean, value: false },
    title: { type: String, value: '' },
    maxHeight: { type: String, value: '66vh' }
  },
  observers: {
    visible(val) {
      // 原生 tabBar 会盖在页面最上层，弹层打开时先隐藏
      if (val) {
        wx.hideTabBar({ animation: false, fail() {} })
      } else {
        wx.showTabBar({ animation: false, fail() {} })
      }
    }
  },
  detached() {
    wx.showTabBar({ animation: false, fail() {} })
  },
  methods: {
    noop() {},
    onClose() {
      this.triggerEvent('close')
    }
  }
})
