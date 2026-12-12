// Reference classification only. No network access, rendering or URL normalization of stored values.
// Syntactic acceptance is NOT proof that the destination is safe or an image.
export function classifyBackupPhotoReference(value){
 if(value===undefined||value===null||value==='')return 'empty';
 if(typeof value!=='string')throw Error('backup_image_reference_review');
 if(value.startsWith('data:image/'))return 'embedded';
 if(!value.startsWith('https://')||value.length>4096||/[\s\\\u0000-\u001f\u007f-\u009f]/u.test(value))throw Error('backup_image_reference_review');
 let u;try{u=new URL(value)}catch{throw Error('backup_image_reference_review')}
 // Reject credentials and ambiguous authority syntax, including an empty userinfo marker.
 const authority=value.slice(8).split(/[/?#]/,1)[0];
 if(!authority||authority.includes('@')||u.protocol!=='https:'||!u.hostname||u.username||u.password)throw Error('backup_image_reference_review');
 return 'external_https_inert';
}
