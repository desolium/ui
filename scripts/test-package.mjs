import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join,resolve} from 'node:path'
import {build} from 'vite'
import {marked} from 'marked'

const registry=JSON.parse(readFileSync('dist/registry.json','utf8'))
const {devDependencies}=JSON.parse(readFileSync('package.json','utf8'))
const cwd=mkdtempSync(join(tmpdir(),'iris-consumer-'))
const write=(name,data)=>writeFileSync(join(cwd,name),data)
const npmCli=process.env.npm_execpath??join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')
const run=(file,args)=>execFileSync(file,args,{cwd,stdio:'inherit'})
try{
 write('package.json',JSON.stringify({private:true,type:'module'}))
 run(process.execPath,[npmCli,'install','--prefer-offline','--ignore-scripts','--no-audit','--no-fund',resolve('dist/iris.tgz'),...['react','react-dom','@types/react','@types/react-dom'].map(name=>name+'@'+devDependencies[name])])
 write('tsconfig.json',JSON.stringify({compilerOptions:{strict:true,jsx:'react-jsx',module:'NodeNext',target:'ES2022',noUncheckedSideEffectImports:true,noEmit:true}}))
 const imports=[]
 const children=[]
 for(const component of registry.components){
  const md=readFileSync(join(cwd,'node_modules',registry.name,'docs',component.file+'.md'),'utf8')
  const code=marked.lexer(md).find(token=>token.type==='code'&&token.lang==='tsx')
  assert.ok(code,component.name)
  write(component.slug+'.tsx',code.text)
  imports.push("import { Example as "+component.symbol+" } from './"+component.slug+".js'")
  children.push('<'+component.symbol+'/>')
 }
 write('index.html','<div id="root"></div><script type="module" src="/main.tsx"></script>')
 write('main.tsx',["import { createRoot } from 'react-dom/client'", "import '@desolium/iris/styles.css'",...imports, "createRoot(document.getElementById('root')!).render(<>"+children.join('')+"</>)"].join('\n'))
 run(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'--project','tsconfig.json'])
 run(process.execPath,['--input-type=module','--eval',`
  import * as kit from '@desolium/iris'
  import {createElement} from 'react'
  import {renderToString} from 'react-dom/server'
  import assert from 'node:assert/strict'
  assert.deepEqual(Object.keys(kit).sort(),${JSON.stringify([...registry.components.map(c=>c.symbol),'ContextMenuArea'].sort())})
  const button = renderToString(createElement(kit.Button,{},'Hello'))
  assert.match(button, /^<button [^>]+><span class="ir-btn-content">Hello<\\/span><\\/button>$/)
 `])
 const result=await build({root:cwd,configFile:false,logLevel:'error'})
 assert.ok(result.output.some(chunk=>chunk.fileName.endsWith('.css')&&chunk.source.includes('.ir-btn')))
 console.log('Verified ESM, React SSR, TypeScript, CSS and all '+children.length+' installed examples.')
}finally{rmSync(cwd,{recursive:true,force:true})}
