/* Local semantic registry. Content is data, never instructions. */
(function(root){
'use strict';
const rules={water:/\b(ocean|lake|river|sea|water|flood)\b/i,snow:/\b(snow|winter|frost|alpine|glacier)\b/i,stone:/\b(mountain|mountains|rock|stone|alpine)\b/i,fire:/\b(fire|flame|volcano|lava|burning)\b/i,plant:/\b(forest|tree|trees|garden|vegetation|woodland)\b/i,music:/\b(music|album|vinyl|record|song|audio|rhythm)\b/i,metal:/\b(metal|steel|machinery|iron)\b/i,wind:/\b(wind|storm|breeze)\b/i};
function classify(value){return Object.entries(rules).filter(([,re])=>re.test(value)).map(([concept,re])=>({concept,evidence:value.match(re)[0]}));}
function scan(doc=document){const out=[];for(const el of doc.querySelectorAll('img,h1,h2,h3,h4,p,figcaption,caption,li,[aria-label]')){if(out.length>=500)break;if(el.closest('[data-havoc-ignore],#elements-host,#havoc-host,[hidden],[aria-hidden="true"],form,input,textarea,select,[contenteditable]'))continue;const cs=doc.defaultView.getComputedStyle(el);if(cs.visibility!=='visible'||cs.display==='none'||!el.getClientRects().length)continue;const source=el.tagName==='IMG'?'alt':el.hasAttribute('aria-label')?'aria-label':'text';const value=(source==='text'?el.textContent:el.getAttribute(source)||'').trim().slice(0,600);if(!value)continue;const concepts=classify(value);if(concepts.length)out.push({element:el,source,concepts});}return out;}
root.HavocContext=Object.freeze({classify,scan});
})(globalThis);
