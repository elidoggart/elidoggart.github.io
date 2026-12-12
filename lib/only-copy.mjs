// Only prose may take the shorter route. Changing a link, an ID, array order
// or shape, a file reference, or any code still requires the full suite.
const copyFields=new Set(['name','title','intro','introduction','subtitle','text','caption','alt',
 'label','note','date','role','credit','profession','description','footer','degree','school','heading','suffix','resumeLabel','linkLabel','divider','placeholder']);

export function onlyCopy(before,after,field=''){
 if(before===after)return true;
 if(typeof before==='string'&&typeof after==='string')return copyFields.has(field);
 if(!before||!after||typeof before!=='object'||typeof after!=='object')return false;
 if(Array.isArray(before)!==Array.isArray(after))return false;
 const keys=Object.keys(before);
 return keys.length===Object.keys(after).length&&keys.every(key=>
  Object.hasOwn(after,key)&&onlyCopy(before[key],after[key],key));
}
