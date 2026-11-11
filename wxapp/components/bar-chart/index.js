Component({
  options: {
    styleIsolation: 'apply-shared'
  },
  properties: {
    /** [{ key, label, height, delay, value }] */
    bars: { type: Array, value: [] },
    /** primary | battery | signal | purple */
    variant: { type: String, value: 'primary' },
    bubble: { type: String, value: '' },
    showLabels: { type: Boolean, value: true }
  },
  methods: {
    onTap(e) {
      this.triggerEvent('bartap', { index: Number(e.currentTarget.dataset.index) })
    }
  }
})
