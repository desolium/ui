export function saved(key:string){
 try{return localStorage.getItem('iris.'+key)}catch{return null}
}
export function save(key:string,value:string){
 try{localStorage.setItem('iris.'+key,value)}catch{/* The app also works without storage. */}
}
