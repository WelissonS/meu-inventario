// Aggregate-only UI boundary. Never return raw JSON, URLs, names, hashes or raw error text.
import {inspectBackupPhotoReferences} from './backup-photo-reference-review.mjs';
const layouts=Object.freeze({'json':'JSON direto','single-json-zip':'ZIP com JSON único','split-zip':'ZIP estruturado'});
const reasons=Object.freeze({
 backup_image_reference_review:'Uma referência fotográfica exige revisão.',
 photo_orientation_review:'Uma fotografia contém metadados de orientação que exigem revisão.',
 photo_animation_review:'Uma imagem animada exige revisão.',
 backup_candidate_size_review:'O backup excede o limite experimental de dados reconstruídos.',
 photo_dimensions_review:'Uma fotografia excede os limites de dimensões.',
 backup_credential_field_review:'Um campo de credencial exige revisão separada.',
 photo_decoder_unavailable:'O decodificador de imagens não está disponível.',
 photo_decode_failed:'Não foi possível validar uma fotografia local.',
 photo_decode_dimensions_review:'As dimensões decodificadas não coincidem.',
 backup_format_review:'O formato precisa ser selecionado explicitamente.'
});
const deny=Object.freeze({restorationAllowed:false,externalFetchAllowed:false,externalRenderingAllowed:false,storageChanged:false});
const count=n=>Number.isSafeInteger(n)&&n>=0;
function held(layout,code){return Object.freeze({status:'review_held',layout,message:Object.hasOwn(reasons,code)?reasons[code]:'Não foi possível concluir a revisão segura do backup.',counts:null,...deny})}
export async function buildPhotoReferenceReviewDisplay(input,{format,decode=globalThis.createImageBitmap}={}){
 const valid=typeof format==='string'&&Object.hasOwn(layouts,format);
 const layout=valid?layouts[format]:'Formato não identificado';
 if(!valid)return held(layout,'backup_format_review');
 try{
  const r=await inspectBackupPhotoReferences(input,{format,decode});
  if(r.status!=='photo_reference_review_only'||r.restorationAuthorized!==false||r.externalFetchAuthorized!==false||r.externalRenderingAuthorized!==false||r.storageChanged!==false||r.credentialsImported!==false)return held(layout,'');
  const s=r.summary;
  const counts=Object.freeze({groups:s.groups,products:s.products,embeddedPhotos:s.embeddedUniquePhotos,externalReferences:s.externalUniqueReferences,groupsWithExternalReference:s.externalReferenceGroups});
  if(!Object.values(counts).every(count)||counts.products>counts.groups||counts.groupsWithExternalReference>counts.groups||counts.externalReferences>counts.groupsWithExternalReference||counts.embeddedPhotos>counts.groups-counts.groupsWithExternalReference||r.requiresExternalReview!==(counts.groupsWithExternalReference>0))return held(layout,'');
  const nativeConfirmed=counts.embeddedPhotos>0&&r.photoDecodeVerified===true&&decode===globalThis.createImageBitmap;
  return Object.freeze({status:'review_only',layout,counts,embeddedDecodeStatus:counts.embeddedPhotos===0?'not_needed':nativeConfirmed?'native_verified':'simulated_or_unconfirmed',externalReviewRequired:counts.groupsWithExternalReference>0,message:counts.groupsWithExternalReference>0?'Referências externas preservadas no arquivo de origem. Não foram abertas. Restauração bloqueada até existir tratamento inativo persistente.':'Revisão concluída. Esta interface não autoriza restauração.',...deny});
 }catch(e){return held(layout,typeof e?.message==='string'?e.message:'')}
}
