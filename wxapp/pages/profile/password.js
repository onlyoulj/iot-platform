const { authApi } = require('../../utils/api')
const { clearSession } = require('../../utils/auth')
const { toast } = require('../../utils/nav')

Page({
  data: {
    saving: false,
    form: {
      old_password: '',
      new_password: '',
      confirm: ''
    }
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  async submit() {
    if (this.data.saving) return
    const { old_password, new_password, confirm } = this.data.form
    if (!old_password || !new_password) return toast('请填写原密码与新密码')
    if (new_password.length < 6 || new_password.length > 32) return toast('新密码需为 6-32 位')
    if (new_password !== confirm) return toast('两次输入的新密码不一致')

    this.setData({ saving: true })
    try {
      await authApi.password({
        old_password,
        new_password
      })
      clearSession()
      wx.showModal({
        title: '修改成功',
        content: '请使用新密码重新登录。',
        showCancel: false,
        confirmColor: '#2b6de8',
        success() {
          wx.reLaunch({ url: '/pages/login/login' })
        }
      })
    } catch (e) {
      // request 层已提示
    } finally {
      this.setData({ saving: false })
    }
  }
})
