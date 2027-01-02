/* Browser-TV remote control semantics. No autoplay, telemetry, account or media-provider change. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else if(root)root.LityfiedTVControls=factory();
})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 function action(event,{active,hidden,dialogOpen,editing}={}){
  if(!event||event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||hidden||dialogOpen||editing)return null;
  // The documented Fire TV Play/Pause event uses keyCode 179. Standards-based
  // remotes can provide a modern media key instead. Do not steal Back, Home,
  // rewind/fast-forward, form keys or ordinary D-pad navigation.
  let command=null;
  if(event.key==='MediaPlayPause'||(event.keyCode===179&&(!event.key||['Unidentified','MediaPlayPause'].includes(event.key))))command='toggle';
  else if(event.key==='MediaPlay')command='join';
  else if(event.key==='MediaPause'||event.key==='MediaStop')command='stop';
  if(command===null)return null;
  if(event.repeat)return 'consume';
  if(command==='toggle')return active?'stop':'join';
  if(command==='join')return active?'consume':'join';
  return active?'stop':'consume';
 }
 function suspend({active,hidden,pictureInPicture,wireless}={}){
  // Preserve the explicitly chosen external playback mode. Ordinary hidden
  // TV browser tabs must release the source rather than play unnoticed.
  return Boolean(active&&hidden&&!pictureInPicture&&!wireless);
 }
 return Object.freeze({action,suspend});
});
