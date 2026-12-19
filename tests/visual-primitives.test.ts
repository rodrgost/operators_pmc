import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { parse, compileScript } from 'vue/compiler-sfc'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as vue from 'vue'
import ts from 'typescript'
import * as presentation from '../apps/web/utils/headquartersPresentation.ts'

function component(name: string): any {
  const filename = 'apps/web/components/'+name+'.vue'
  const { descriptor, errors } = parse(readFileSync(filename,'utf8'), { filename })
  expect(errors).toEqual([])
  const compiled = compileScript(descriptor, {
    id: name, inlineTemplate: true,
    fs: { fileExists: existsSync, readFile: path => readFileSync(path,'utf8') },
  })
  const code = ts.transpileModule(compiled.content, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  const module = { exports: {} as any }
  function require(path: string) {
    if (path === 'vue') return vue
    if (path === './MetricBar.vue') return { default: component('MetricBar') }
    if (path.endsWith('/headquartersPresentation')) return presentation
    throw new Error('Unexpected dependency: '+path)
  }
  runInNewContext(code, { module, exports: module.exports, require })
  return module.exports.default
}

const render = (name: string, props: Record<string, unknown>) =>
  renderToString(createSSRApp({ render: () => h(component(name), props) }))

describe('Primitivos visuais do comando', () => {
  it('capacidade mantém valores reais mesmo se exceder o máximo', async () => {
    const html = await render('CapacityBar', { label: 'Vagas', value: 8, maximum: 6, tone: 'warning' })
    expect(html).toContain('8/6')
    expect(html).toContain('width:100%')
    expect(html).toContain('tone-warning')
    expect(html).toContain('meter-thin')
    expect(html).toContain('hq-capacity')
  })

  it('condição mantém porcentagem e tom, com a espessura original', async () => {
    const html = await render('ConditionIndicator', { value: 35, tone: 'danger' })
    expect(html).toContain('Condição')
    expect(html).toContain('35%')
    expect(html).toContain('width:35%')
    expect(html).toContain('tone-danger')
    expect(html).toContain('meter-standard')
    expect(html).toContain('hq-condition')
  })

  it('capacidade zero não gera valores inválidos no preenchimento', async () => {
    const html = await render('CapacityBar', { label: 'Vagas', value: 0, maximum: 0 })
    expect(html).toContain('0/0')
    expect(html).toContain('width:0%')
    expect(html).not.toContain('NaN')
    expect(html).toContain('aria-hidden="true"')
  })

  it('modo compacto conserva o rótulo para leitores de tela e o valor visível', async () => {
    const html = await render('MetricBar', { label: 'Compatibilidade de atributos', value: 67, maximum: 100, displayValue: '67/100', hideLabel: true })
    expect(html).toContain('meter-label-hidden')
    expect(html).toContain('class="sr-only">Compatibilidade de atributos')
    expect(html).toContain('67/100')
    expect(html).toContain('width:67%')
  })

  it('carrega os primitivos depois dos tokens e antes dos estilos de tela', () => {
    const config = readFileSync('apps/web/nuxt.config.ts','utf8')
    expect(config.indexOf('design-tokens.css')).toBeLessThan(config.indexOf('visual-primitives.css'))
    expect(config.indexOf('visual-primitives.css')).toBeLessThan(config.indexOf('main.css'))
  })
})
