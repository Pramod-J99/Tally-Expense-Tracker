window.fakeMicStarts = 0;
window.sentences = [];
window.webkitSpeechRecognition = window.SpeechRecognition = class {
  start(){window.mic=this;window.fakeMicStarts++; this.onstart();}
  stop(){window.mic=null;this.onend();}
  abort(){this.stop();}
};
window.say = text => window.mic.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:text}}]});
window.SpeechSynthesisUtterance = class {constructor(text){this.text=text;}};
Object.defineProperty(window,"speechSynthesis",{value:{
  speak(s){ if(window.mic)throw Error("mic active");window.current=s;window.sentences.push(s.text);},
  cancel(){window.current=null;}
}});
window.finish = ()=>{while(window.current){const old=window.current;window.current=null;old.onend();}};
if (sessionStorage.getItem('noVoice')) {
 window.SpeechRecognition=undefined;
 window.webkitSpeechRecognition=undefined;
}
