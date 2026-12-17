import TextMaterial from './component.vue'
import type { MaterialDefinition } from '@/schema/material.ts'
import { TextSchema } from '@/materials/text/schame.ts'

const textMaterial: MaterialDefinition = {
  // 物料元数据
  name: '文本',
  group: 'info',
  icon: 'solar:text-bold',
  configSchema: TextSchema,
  // 表单的配置
  setters: [
    {
      type: 'input',
      label: '内容',
      key: 'props.content',
    },
    {
      type: 'color',
      label: '颜色',
      key: 'style.color',
    },
    {
      type: 'number',
      label: '字号',
      key: 'style.fontSize',
    },
  ],
  eventOptions: [
    {
      label: '点击事件',
      value: 'click',
      trigger: '用户点击文本节点时触发',
      payload: 'MouseEvent，鼠标事件对象',
    },
    {
      label: '双击事件',
      value: 'dblclick',
      trigger: '用户双击文本节点时触发',
      payload: 'MouseEvent，鼠标事件对象',
    },
    {
      label: '组件挂载',
      value: 'vnodeMounted',
      trigger: '文本节点挂载到页面后触发',
      payload: '无参数',
    },
  ],
  // DSL设计
  schema: {
    type: 'text',
    name: '普通文本',
    layout: {
      x: 0,
      y: 0,
      width: 300,
      height: 50,
    },
    style: {
      color: '#ff0',
      fontSize: 20,
    },
    props: {
      content: 'hello world',
    },
    events: [
      {
        type: 'click',
        name: 'fn',
        code: 'console.log(123)',
        title: '点击事件',
      },
    ],
  },
}

export function install(regisiter) {
  regisiter(textMaterial, TextMaterial)
}
