import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,readdirSync,renameSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

// Include extensions for applications using NodeNext module resolution.
for (const file of readdirSync('lib').filter(name => name.endsWith('.d.ts'))) {
 const path=join('lib',file)
 const types=readFileSync(path,'utf8').replace(/from (["'])(\.\/[\w-]+)\1/g, 'from $1$2.js$1')
 writeFileSync(path,types)
}
writeFileSync('lib/styles.css.d.ts','export {}\n')
const destination='node_modules/.cache/iris'
mkdirSync(destination,{recursive:true})
const [{filename,size}]=JSON.parse(execFileSync('npm',['pack','--ignore-scripts','--json','--pack-destination',destination],{encoding:'utf8'}))
renameSync(join(destination,filename),join(destination,'iris.tgz'))
console.log('Packaged',filename,'('+size+' bytes)')
