// ============================================
// COMPARTIR EVENTOS COMO IMAGEN
// Dofuspedia API + PNG generado en el navegador
// ============================================
(() => {
    "use strict";

    const API = "https://dofuspedia.fandom.com/es/api.php";
    const WIDTH = 800;
    const HEIGHT = 450;
    const imageCache = new Map();

    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

    function cleanText(value) {
        return String(value || "").replace(/\s+/g, " ").trim();
    }

    function normalizeTitle(value) {
        return cleanText(value).replace(/\.(png|jpe?g|gif|webp|svg)$/i, "")
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
            .replace(/^(file|archivo):/i, "").replace(/[_-]+/g, " ").replace(/[^a-z0-9 ]/g, " ")
            .replace(/\s+/g, " ").trim();
    }

    function truncate(ctx, value, maxWidth) {
        let text = cleanText(value);
        if (ctx.measureText(text).width <= maxWidth) return text;
        while (text.length && ctx.measureText(text + "…").width > maxWidth) {
            text = text.slice(0, -1);
        }
        return text.trimEnd() + "…";
    }

    function formatEventDate(value) {
        if (typeof formatDate === "function") {
            return formatDate(new Date(value + "T12:00:00"));
        }
        return new Date(value + "T12:00:00").toLocaleDateString("es-ES", {
            day: "numeric", month: "long", year: "numeric"
        });
    }

    const TIMEZONES = [
        {flag:"🇵🇪",code:"pe",zone:"America/Lima"},
        {flag:"🇨🇴",code:"co",zone:"America/Bogota"},
        {flag:"🇪🇨",code:"ec",zone:"America/Guayaquil"},
        {flag:"🇻🇪",code:"ve",zone:"America/Caracas"},
        {flag:"🇧🇴",code:"bo",zone:"America/La_Paz"},
        {flag:"🇨🇱",code:"cl",zone:"America/Santiago"},
        {flag:"🇦🇷",code:"ar",zone:"America/Argentina/Buenos_Aires"},
        {flag:"🇺🇾",code:"uy",zone:"America/Montevideo"},
        {flag:"🇵🇾",code:"py",zone:"America/Asuncion"},
        {flag:"🇲🇽",code:"mx",zone:"America/Mexico_City"},
        {flag:"🇨🇷",code:"cr",zone:"America/Costa_Rica"},
        {flag:"🇵🇦",code:"pa",zone:"America/Panama"},
        {flag:"🇩🇴",code:"do",zone:"America/Santo_Domingo"},
        {flag:"🇪🇸",code:"es",zone:"Europe/Madrid"}
    ];
    const flagCache = new Map();

    async function loadFlag(code) {
        if (!flagCache.has(code)) {
            const points = [...code.toUpperCase()].map(ch => (0x1f1e6 + ch.charCodeAt(0) - 65).toString(16)).join("-");
            flagCache.set(code, loadCanvasImage("https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/" + points + ".png").catch(() => null));
        }
        return flagCache.get(code);
    }

    function groupTimes(event) {
        const groups = new Map();
        TIMEZONES.forEach(item => {
            const time = getEventTime(event, item.zone);
            if (!groups.has(time)) groups.set(time, []);
            if (!groups.get(time).some(country => country.zone === item.zone)) groups.get(time).push(item);
        });
        return [...groups.entries()].map(([time, countries]) => ({time, countries}))
            .sort((a,b)=>a.time.localeCompare(b.time));
    }

    function getEventInstant(event) {
        if (typeof eventDateTimeToDate === "function") return eventDateTimeToDate(event.event_date,event.event_time,event.timezone||"America/Lima");
        const [year,month,day]=String(event.event_date||"").split("-").map(Number);
        const [hours,minutes]=String(event.event_time||"").split(":").map(Number);
        if (![year,month,day,hours,minutes].every(Number.isFinite)) return null;
        const approximate=new Date(Date.UTC(year,month-1,day,hours,minutes));
        const zone=event.timezone||"America/Lima";
        const parts=new Intl.DateTimeFormat("en-US",{timeZone:zone,timeZoneName:"longOffset"}).formatToParts(approximate);
        const offset=parts.find(part=>part.type==="timeZoneName")?.value||"GMT";
        const match=offset.match(/GMT([+-])(\d{2}):(\d{2})/);
        if(!match)return approximate;
        const mins=(Number(match[2])*60+Number(match[3]))*(match[1]==="+"?1:-1);
        return new Date(approximate.getTime()-mins*60000);
    }

    function getEventTime(event,timezone) {
        const instant=getEventInstant(event);
        if(!instant)return String(event.event_time||"").slice(0,5);
        return new Intl.DateTimeFormat("es-PE",{timeZone:timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(instant);
    }

    function getEventTypeLabel(type) {
        return ({dungeon:"MAZMORRA",quest:"MISIÓN",infinite_dreams:"SUEÑOS INFINITOS",commission:"ENCARGO",raid:"RAID",farm:"DROP / FARM",wanted:"BUSCA Y CAPTURA",other:"OTRA ACTIVIDAD"})[type]||"ACTIVIDAD";
    }

    function wrapCanvasText(ctx,text,maxWidth) {
        const words=String(text||"").split(/\s+/),lines=[];
        let line="";
        for(const word of words){const candidate=line?line+" "+word:word;if(line&&ctx.measureText(candidate).width>maxWidth){lines.push(line);line=word;}else line=candidate;}
        if(line)lines.push(line);
        return lines;
    }

    function stripEventAnnotations(value) {
        let text=cleanText(value);
        // Quita aclaraciones entre paréntesis/corchetes, incluso si hay más de una.
        let previous;
        do {
            previous=text;
            text=text.replace(/\([^()]*\)|\[[^\[\]]*\]/g," ");
        } while(text!==previous);
        return text.replace(/\s+/g," ").trim();
    }
    function cleanBossTerm(value) {
        return stripEventAnnotations(value)
            .replace(/^(expedicion|mazmorra|dungeon|raid|grupo|salida|actividad|evento)\s+(?:de|del|para)\s+/i,"")
            .replace(/\b(?:con|sin|sans|com)\s+(?:idolo|idol|idole)s?\b/gi," ")
            .replace(/\b(?:duo|trio|score|logro|exito|exitos|hardcore|estatua|especial|primer[oa]?)\b/gi," ")
            .replace(/\s+/g," ").trim();
    }
    function getImagePlan(event) {
        const original=cleanText(event.name);
        const withoutNotes=stripEventAnnotations(original);
        const normalized=normalizeTitle(withoutNotes);
        const core=cleanBossTerm(withoutNotes);
        if(normalized.includes("reina amirukam"))return {background:["Recuerdo de Imagiro"],bosses:["Reina Amirukam"]};
        if(normalized.includes("sombra"))return {background:["Piramide de Sombra"],bosses:["Sombra"]};
        if(normalized.includes("vortex")&&normalized.includes("kontatras"))return {background:["Ojo de Vórtex","Ojo de Vortex"],bosses:["Vórtex","Vortex","Conde Kontatrás","Conde Kontatras"]};
        if(normalized.includes("minotot"))return {background:["Laberinto del Minotauroro","Mazmorra del Minotot","Minotot"],bosses:["Minotot"]};
        const terms=core.split(/\s+(?:y|&|\+)\s+/i).map(cleanBossTerm).filter(Boolean);
        return {background:[...new Set([original,withoutNotes,normalized,core].filter(Boolean))],bosses:terms.length>1?terms:[core||normalized||original]};
    }
    function getSearchVariants(term) {
        const clean=cleanText(term);
        const noNotes=cleanBossTerm(clean);
        const normalized=normalizeTitle(noNotes);
        const variants=new Set([clean,noNotes,normalized].filter(Boolean));
        // Prueba variantes con una vocal acentuada cada vez; evita la explosión combinatoria.
        const accentOptions={a:"á",e:"é",i:"í",o:"ó",u:"ú"};
        const words=normalized.split(/\s+/).filter(Boolean);
        words.forEach((word,wordIndex)=>{
            [...word].forEach((char,charIndex)=>{
                const accented=accentOptions[char];
                if(!accented)return;
                const changed=word.slice(0,charIndex)+accented+word.slice(charIndex+1);
                const phrase=words.map((part,index)=>index===wordIndex?changed:part).join(" ");
                variants.add(phrase);
            });
        });
        return [...variants].filter(Boolean).slice(0,10);
    }
    async function searchPrefixPages(term) {
        const prefix = cleanText(term).replace(/^(File|Archivo):/i, "");
        if (!prefix) return [];
        const names = new Set();
        let continuation = null;
        let requests = 0;
        do {
            const params = new URLSearchParams({
                action: "query",
                list: "allimages",
                aiprefix: prefix,
                ailimit: "max",
                aisort: "name",
                format: "json",
                origin: "*"
            });
            if (continuation) {
                Object.entries(continuation).forEach(([key, value]) => params.set(key, value));
            }
            const response = await fetch(API + "?" + params.toString());
            if (!response.ok) throw new Error("No se pudieron buscar archivos por nombre en Dofuspedia (HTTP " + response.status + ").");
            const data = await response.json();
            (data.query?.allimages || []).forEach(file => {
                if (file.name) names.add("File:" + file.name);
            });
            continuation = data.continue || null;
            requests++;
        } while (continuation && requests < 3 && names.size < 1500);

        const titles = [...names];
        const pages = [];
        for (let i = 0; i < titles.length; i += 50) {
            const params = new URLSearchParams({
                action: "query",
                titles: titles.slice(i, i + 50).join("|"),
                prop: "info",
                format: "json",
                origin: "*"
            });
            const response = await fetch(API + "?" + params.toString());
            if (!response.ok) throw new Error("No se pudieron consultar los archivos encontrados por nombre.");
            const data = await response.json();
            pages.push(...Object.values(data.query?.pages || {}).filter(page => page.pageid));
        }
        return pages;
    }

    async function searchPages(term) {
        const variants = getSearchVariants(term);
        const extensions = [".png", ".jpg", ".jpeg", ".webp", ".gif"];
        const searchTerms = new Set();
        variants.forEach(value => {
            searchTerms.add(value);
            if (!/\\.(png|jpe?g|webp|gif|svg)$/i.test(value)) {
                extensions.forEach(extension => searchTerms.add(value + extension));
            }
        });
        const terms = [...searchTerms].slice(0, 50);
        const searchExpression = terms.map(value => '"' + value.replace(/"/g, "") + '"').join(" OR ");
        const params = new URLSearchParams({
            action: "query", list: "search", srsearch: searchExpression,
            srnamespace: "6", srlimit: "50", format: "json", origin: "*"
        });
        const response = await fetch(API + "?" + params.toString());
        if (!response.ok) throw new Error("No se pudo consultar Dofuspedia (HTTP " + response.status + ").");
        const data = await response.json();
        const searchResults = data.query?.search || [];

        const exactParams = new URLSearchParams({
            action: "query",
            titles: terms.map(value => "File:" + value).join("|"),
            prop: "info",
            format: "json",
            origin: "*"
        });
        const exactResponse = await fetch(API + "?" + exactParams.toString());
        if (!exactResponse.ok) throw new Error("No se pudieron consultar los nombres exactos de archivos.");
        const exactData = await exactResponse.json();
        const exactPages = Object.values(exactData.query?.pages || {}).filter(page => page.pageid);

        // allimages encuentra también variantes cuyo nombre empieza por el término,
        // por ejemplo «Restos silenciosos -55 -55.png».
        const prefixPages = await searchPrefixPages(term);
        const matches = new Map();
        [...searchResults, ...exactPages, ...prefixPages].forEach(page => {
            if (page.pageid) matches.set(page.pageid, page);
        });
        const ids = [...matches.keys()];
        if (!ids.length) return [];

        const pages = [];
        for (let i = 0; i < ids.length; i += 50) {
            const imageParams = new URLSearchParams({
                action: "query",
                pageids: ids.slice(i, i + 50).join("|"),
                prop: "imageinfo",
                iiprop: "url|size",
                iiurlwidth: "900",
                format: "json",
                origin: "*"
            });
            const imageResponse = await fetch(API + "?" + imageParams.toString());
            if (!imageResponse.ok) throw new Error("No se pudieron recuperar las imágenes de Dofuspedia (HTTP " + imageResponse.status + ").");
            const imageData = await imageResponse.json();
            pages.push(...Object.values(imageData.query?.pages || {}));
        }
        return pages;
    }
    function scoreImage(page, term, role) {
        const title=normalizeTitle(page.title), query=normalizeTitle(term), info=page.imageinfo?.[0]||{};
        const width=info.thumbwidth||info.width||0, height=info.thumbheight||info.height||0, ratio=width&&height?width/height:0;
        const excluded=/\b(lana|piel|hueso|cola|cuerno|diente|pluma|escama|recurso|ingrediente|capa|sombrero|amuleto|anillo|botas|cinturon|escudo|espada|martillo|set|conjunto|receta|pocima|gema|runa|llave|ficha|moneda|interfaz|inventario|icono|miniatura|thumb)\b/i;
        const queryWords=query.split(/\s+/).filter(w=>w.length>2);
        let score=title===query?32:title.includes(query)?22:0;
        for(const word of queryWords)if(title.includes(word))score+=6;
        if(queryWords.length===1 && title.split(" ").some(word=>word===queryWords[0]))score+=10;
        if(excluded.test(title))score-=30;
        if(role==="background"){
            if(ratio>=1.35)score+=12;else if(ratio>=1.1)score+=5;else score-=8;
            if(/dungeon rusher|captura|zona|mazmorra|mapa|paisaje|fondo|sala|entorno|recuerdo|piramide/i.test(title))score+=10;
            if(/monstruo|boss|jefe|personaje|npc|minotot|amirukam|vortex|kontatras|sombra/i.test(title))score-=40;
            if(width>=900)score+=5;
        }else{
            if(ratio>=.75&&ratio<=1.25)score+=10;else if(ratio<.75)score+=4;else score-=8;
            if(/monstruo|boss|jefe|personaje|reina|minotot|vortex|kontatras|sombra/i.test(title))score+=8;
            if(/\.png$/i.test(page.title))score+=12;
            else if(/\.(jpe?g|webp)$/i.test(page.title))score-=6;
            if(/dungeon rusher|captura|zona|mazmorra|mapa|paisaje|fondo|sala/i.test(title))score-=5;
            if(width>=300)score+=3;
        }
        return score;
    }
    async function searchBackgroundPages(term) {
        const params=new URLSearchParams({action:"query",list:"search",srsearch:'"'+cleanText(term).replace(/"/g,"")+'"',srnamespace:"6",srlimit:"30",format:"json",origin:"*"});
        const response=await fetch(API+"?"+params.toString());
        if(!response.ok)throw new Error("No se pudo buscar el fondo en Dofuspedia (HTTP "+response.status+").");
        const data=await response.json();
        let ids=(data.query?.search||[]).map(page=>page.pageid).filter(Boolean);
        if(!ids.length){
            const titles=[".png",".jpg",".jpeg",".webp",".gif"].map(ext=>"File:"+cleanText(term)+ext);
            const exactParams=new URLSearchParams({action:"query",titles:titles.join("|"),prop:"info",format:"json",origin:"*"});
            const exactResponse=await fetch(API+"?"+exactParams.toString());
            if(!exactResponse.ok)throw new Error("No se pudieron consultar los nombres del fondo.");
            ids=Object.values((await exactResponse.json()).query?.pages||{}).filter(page=>page.pageid).map(page=>page.pageid);
        }
        if(!ids.length)return [];
        const imageParams=new URLSearchParams({action:"query",pageids:ids.join("|"),prop:"imageinfo",iiprop:"url|size",iiurlwidth:"1200",format:"json",origin:"*"});
        const imageResponse=await fetch(API+"?"+imageParams.toString());
        if(!imageResponse.ok)throw new Error("No se pudo recuperar el fondo de Dofuspedia.");
        return Object.values((await imageResponse.json()).query?.pages||{});
    }
    async function findBestImage(terms,role) {
        const searches=await Promise.all(terms.filter(Boolean).map(term=>role==="background"?searchBackgroundPages(term):searchPages(term)));
        const all=[],seen=new Set();
        searches.flat().forEach(page=>{if(!seen.has(page.pageid)){seen.add(page.pageid);all.push(page);}});
        const ranked=all.map(page=>({page,score:Math.max(...terms.map(term=>scoreImage(page,term,role)))})).sort((a,b)=>b.score-a.score);
        const candidates=ranked.filter(item=>{
            const title=normalizeTitle(item.page.title);
            if(role==="background" && terms.some(term=>normalizeTitle(term)==="piramide de sombra")){
                return title.includes("piramide") && title.includes("sombra") && (item.page.imageinfo?.[0]?.thumbwidth||item.page.imageinfo?.[0]?.width||0)>=500;
            }
            if(role==="background"){
                const words=normalizeTitle(terms[0]).split(" ").filter(word=>word.length>2);
                // Un fondo debe corresponder al nombre buscado; evita elegir por accidente el PNG del jefe.
                return words.length>0 && words.every(word=>title.split(" ").includes(word));
            }
            if(role==="boss"){
                const words=normalizeTitle(cleanBossTerm(terms[0])).split(" ").filter(word=>word.length>2);
                const titleWords=title.split(" ").filter(Boolean);
                const allowedExtraWords=new Set(["dofus","boss","monstruo","monster","jefe","creature","creatura","png","jpg","jpeg","webp","gif","web","hd","190","200","illustration","artwork","official"]);
                // Exige el nombre completo, pero tolera sufijos habituales de archivos y versiones del juego.
                return words.length>0 &&
                    words.every(word=>titleWords.includes(word)) &&
                    titleWords.every(word=>words.includes(word)||allowedExtraWords.has(word));
            }
            return true;
        });
        const page=candidates.find(item=>item.score>=(role==="background"?15:18))?.page,info=page?.imageinfo?.[0];
        return info?{url:info.thumburl||info.url,fallbackUrl:info.url,width:info.thumbwidth||info.width||0,height:info.thumbheight||info.height||0,title:page.title}:null;
    }
    async function searchDofuspediaImages(event) {
        const plan=getImagePlan(event);
        const [background,bossResults]=await Promise.all([
            findBestImage(plan.background,"background"),
            Promise.all(plan.bosses.map(term=>findBestImage([term],"boss")))
        ]);
        const bosses=bossResults.filter(Boolean);
        const bossTitles=new Set(bosses.map(item=>normalizeTitle(item.title)));
        const safeBackground=background&&!bossTitles.has(normalizeTitle(background.title))?background:null;
        return {background:safeBackground,bosses};
    }

    async function searchFileSuggestions(term) {
        const query=cleanText(term).replace(/\s+/g," ").trim();if(query.length<2)return[];
        const params=new URLSearchParams({action:"query",generator:"search",gsrsearch:query,gsrnamespace:"6",gsrlimit:"8",prop:"imageinfo",iiprop:"url",iiurlwidth:"180",format:"json",origin:"*"});
        const response=await fetch(API+"?"+params.toString());if(!response.ok)throw new Error("Dofuspedia respondió con HTTP "+response.status+".");
        const data=await response.json();return Object.values(data.query?.pages||{}).map(page=>{const info=page.imageinfo?.[0];return info?.url?{title:page.title||"",imageUrl:info.url,thumbnailUrl:info.thumburl||info.url}:null}).filter(Boolean).slice(0,8);
    }
    function loadCanvasImage(url,fallbackUrl=null,expectedWidth=0,expectedHeight=0) {
        const load=source=>new Promise((resolve,reject)=>{
            const image=new Image();
            image.crossOrigin="anonymous";
            const timeout=setTimeout(()=>{image.src="";reject(new Error("La carga de la imagen agotó el tiempo de espera."))},3500);
            image.onload=()=>{
                clearTimeout(timeout);
                const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
                if((expectedWidth&&width!==expectedWidth)||(expectedHeight&&height!==expectedHeight)){
                    reject(new Error("La miniatura recibida no coincide con las dimensiones del archivo."));
                    return;
                }
                resolve(image);
            };
            image.onerror=()=>{clearTimeout(timeout);reject(new Error("La imagen no se pudo cargar."))};
            image.src=source;
        });
        return load(url).catch(error=>{
            if(fallbackUrl&&fallbackUrl!==url)return load(fallbackUrl);
            throw error;
        });
    }

    function loadGuildShield() {
        if(!imageCache.has("guild-shield"))imageCache.set("guild-shield",loadCanvasImage("escudo.jpg").catch(error=>{console.warn("No se pudo cargar el escudo del gremio:",error);return null;}));
        return imageCache.get("guild-shield");
    }

    function drawCover(ctx, image, x, y, width, height) {
        const scale = Math.max(width / image.width, height / image.height);
        const sw = width / scale;
        const sh = height / scale;
        const sx = (image.width - sw) / 2;
        const sy = (image.height - sh) / 2;
        ctx.drawImage(image, sx, sy, sw, sh, x, y, width, height);
    }

    async function drawCard(event,participants,background,bosses) {
        const canvas=document.createElement("canvas");canvas.width=WIDTH;canvas.height=HEIGHT;
        const ctx=canvas.getContext("2d");
        ctx.save();
        ctx.fillStyle="#24272b";ctx.fillRect(0,0,WIDTH,HEIGHT);
        if(background)drawCover(ctx,background,0,0,WIDTH,HEIGHT);
        const overlay=ctx.createLinearGradient(0,0,WIDTH,HEIGHT);
        overlay.addColorStop(0,"rgba(25,27,30,.76)");overlay.addColorStop(.58,"rgba(25,27,30,.56)");overlay.addColorStop(1,"rgba(25,27,30,.40)");
        ctx.fillStyle=overlay;ctx.fillRect(0,0,WIDTH,HEIGHT);
        if(bosses?.length){
            const maxHeight=250,count=bosses.length,slotWidth=count>1?Math.min(245,(260-(count-1)*4)/count):245;
            bosses.forEach((boss,index)=>{if(!boss)return;const scale=Math.min(slotWidth/boss.width,maxHeight/boss.height),w=boss.width*scale,h=boss.height*scale,x=count>1?520+index*(slotWidth+4)+(slotWidth-w)/2:770-w;ctx.save();ctx.shadowColor="rgba(0,0,0,.65)";ctx.shadowBlur=22;ctx.shadowOffsetY=8;ctx.drawImage(boss,x,215-h/2,w,h);ctx.restore();});
        }
        ctx.strokeStyle="#f73d00";ctx.lineWidth=3;ctx.strokeRect(16,16,WIDTH-32,HEIGHT-32);
        const guildShield=await loadGuildShield();
        if(guildShield){ctx.save();ctx.drawImage(guildShield,42,36,46,46);ctx.restore();}
        ctx.textAlign="left";ctx.fillStyle="#f73d00";ctx.font="bold 16px Tahoma,sans-serif";ctx.fillText("AVENTUWEWOS DEL WEY WABBIT",guildShield?100:60,63);

        const titleWidth=bosses?.length?440:675;
        let fontSize=39,lines=[];
        do{ctx.font="bold "+fontSize+"px Tahoma,sans-serif";lines=wrapCanvasText(ctx,event.name||"Actividad del gremio",titleWidth);if(lines.length<=5||fontSize<=20)break;fontSize-=2;}while(fontSize>18);
        ctx.font="bold "+fontSize+"px Tahoma,sans-serif";ctx.fillStyle="#fff";
        const lineHeight=Math.round(fontSize*1.12),startY=lines.length>2?105:151;
        lines.forEach((line,i)=>ctx.fillText(line,60,startY+i*lineHeight));
        const typeLabel=getEventTypeLabel(event.type);

        ctx.strokeStyle="rgba(247,61,0,.72)";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(60,250);ctx.lineTo(740,250);ctx.stroke();
        const blocks=[
            {x:62,label:"FECHA",value:formatEventDate(event.event_date)},
            {x:300,label:"TIPO DE ACTIVIDAD",value:typeLabel},
            {x:540,label:Number(event.capacity)===1?"CUPO":"CUPOS",value:Number(event.capacity)>0?String(Math.trunc(Number(event.capacity))):"Sin límite"}
        ];
        blocks.forEach(block=>{ctx.fillStyle="#f73d00";ctx.font="bold 12px Tahoma,sans-serif";ctx.fillText(block.label,block.x,280);ctx.fillStyle="#fff";ctx.font="bold 19px Tahoma,sans-serif";ctx.fillText(truncate(ctx,block.value,block.x===540?190:215),block.x,307);});
        ctx.fillStyle="#f73d00";ctx.font="bold 12px Tahoma,sans-serif";ctx.fillText("HORARIOS",62,341);
        const groups=groupTimes(event);
        const flagImages=await Promise.all([...new Set(groups.flatMap(group=>group.countries.map(item=>item.code)))].map(async code=>[code,await loadFlag(code)]));
        const flags=new Map(flagImages);
        ctx.font="bold 13px Tahoma,sans-serif";ctx.textAlign="left";
        const scheduleX=62,scheduleWidth=676,groupGap=groups.length>1?Math.max(12,(scheduleWidth-groups.reduce((sum,group)=>sum+group.countries.length*16+5+ctx.measureText(group.time).width,0))/(groups.length-1)):0;
        let scheduleCursor=scheduleX;
        groups.forEach((group,index)=>{
            const timeWidth=ctx.measureText(group.time).width;
            const groupWidth=group.countries.length*16+5+timeWidth;
            const gy=365;
            let cx=scheduleCursor;
            group.countries.forEach(country=>{
                const flag=flags.get(country.code);
                if(flag)ctx.drawImage(flag,cx,gy-11,14,11);
                cx+=16;
            });
            ctx.fillStyle="#fff";ctx.fillText(group.time,cx+2,gy);
            scheduleCursor+=groupWidth+groupGap;
            if(index<groups.length-1){
                const separatorX=scheduleCursor-groupGap/2;
                ctx.strokeStyle="#f73d00";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(separatorX,351);ctx.lineTo(separatorX,369);ctx.stroke();
            }
        });
        ctx.textAlign="right";ctx.fillStyle="rgba(255,255,255,.62)";ctx.font="11px Tahoma,sans-serif";ctx.fillText("CALENDARIO DEL GREMIO · TAL KASHA",738,438);
        ctx.restore();
        return canvas;
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    const previewStates = new Map();

    function getFilename(event) {
        return ("evento-" + cleanText(event.name)).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-zA-Z0-9-]+/g, "-").replace(/^-|-$/g, "").toLowerCase() + ".png";
    }

    async function canvasBlob(canvas) {
        return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("No se pudo generar el PNG.")), "image/png"));
    }

    async function renderInlinePreview(card, event, state) {
        state.event = event;
        const old = card.querySelector(".event-image-preview");
        if (old) old.remove();
        const panel = document.createElement("section");
        panel.className = "event-image-preview";
        panel.innerHTML = '<div class="event-image-preview-header"><strong>🖼️ Vista previa de la imagen</strong><span class="event-image-preview-status">Preparando…</span></div><div class="event-image-preview-layout"><div class="event-image-preview-art"><canvas class="event-image-preview-canvas" width="800" height="450"></canvas><div class="event-image-preview-actions"><button type="button" class="event-image-copy">📋 Copiar imagen</button><button type="button" class="event-image-download">⬇️ Descargar PNG</button></div></div><div class="event-image-preview-editor"><details class="share-image-search" open><summary>Editar imagen</summary><div class="share-image-search-form"><input type="search" class="share-image-query" placeholder="Ej. Recuerdo de Imagiro, Reina Amirukam…"><button type="button" class="share-image-search-button">Buscar</button></div><p class="share-image-help">Busca imágenes en Dofuspedia para cambiar el fondo o añadir jefes. También puedes quitar los jefes añadidos.</p><div class="event-image-current-bosses"></div><div class="share-image-results"></div></details></div></div>';
        const canvas = panel.querySelector("canvas");
        const ctx = canvas.getContext("2d");
        const status = panel.querySelector(".event-image-preview-status");
        const query = panel.querySelector(".share-image-query");
        const results = panel.querySelector(".share-image-results");
        const searchButton = panel.querySelector(".share-image-search-button");
        const bossList = panel.querySelector(".event-image-current-bosses");
        const copyButton = panel.querySelector(".event-image-copy");
        const downloadButton = panel.querySelector(".event-image-download");
        card.appendChild(panel);

        const redraw = async () => {
            state.participants = state.event.id === "__draft__" ? [] : (typeof getEventParticipants === "function" ? getEventParticipants(state.event.id) : []);
            const rendered = await drawCard(state.event, state.participants, state.background, state.bosses);
            ctx.clearRect(0, 0, WIDTH, HEIGHT);
            ctx.drawImage(rendered, 0, 0);
            status.textContent = "Imagen generada en este navegador";
            renderBossList();
        };

        const renderBossList = () => {
            bossList.innerHTML = "";
            if (!state.bosses.length) {
                bossList.textContent = "No hay jefes añadidos.";
                return;
            }
            const heading = document.createElement("div");
            heading.className = "event-image-boss-heading";
            heading.textContent = "Jefes incluidos";
            bossList.appendChild(heading);
            state.bosses.forEach((boss, index) => {
                const row = document.createElement("div");
                row.className = "event-image-boss-item";
                const label = document.createElement("span");
                label.textContent = "Jefe " + (index + 1);
                const remove = document.createElement("button");
                remove.type = "button";
                remove.textContent = "✕ Eliminar";
                remove.addEventListener("click", async () => {
                    state.manualRevision = (state.manualRevision || 0) + 1;
                    state.bosses.splice(index, 1);
                    try { await redraw(); } catch (error) { status.textContent = error.message; }
                });
                row.append(label, remove);
                bossList.appendChild(row);
            });
        };

        const doSearch = async () => {
            const term = cleanText(query.value);
            if (!term) return;
            searchButton.disabled = true;
            searchButton.textContent = "Buscando…";
            results.innerHTML = "";
            try {
                const pages = await searchPages(term);
                pages.sort((a, b) => scoreImage(b, term, "boss") - scoreImage(a, term, "boss"));
                if (!pages.length) {
                    results.textContent = "No se encontraron imágenes. Prueba con otro término.";
                    return;
                }
                pages.slice(0, 30).forEach(page => {
                    const info = page.imageinfo?.[0], url = info?.thumburl || info?.url;
                    if (!url) return;
                    const item = document.createElement("div");
                    item.className = "share-image-result";
                    const fallbackUrl = info.url, expectedWidth = info.thumbwidth || info.width || 0, expectedHeight = info.thumbheight || info.height || 0;
                    const img = document.createElement("img");
                    img.src = url; img.alt = page.title; img.loading = "lazy";
                    img.addEventListener("error", () => { if (fallbackUrl && img.dataset.original !== "true") { img.dataset.original = "true"; img.src = fallbackUrl; } });
                    img.addEventListener("load", () => { if (fallbackUrl && img.dataset.original !== "true" && ((expectedWidth && img.naturalWidth !== expectedWidth) || (expectedHeight && img.naturalHeight !== expectedHeight))) { img.dataset.original = "true"; img.src = fallbackUrl; } });
                    const title = document.createElement("span");
                    title.textContent = page.title.replace(/^(File|Archivo):/i, "");
                    const bg = document.createElement("button");
                    bg.type = "button"; bg.textContent = "Usar de fondo";
                    bg.addEventListener("click", async () => {
                        bg.disabled = true;
                        try {
                            state.manualRevision = (state.manualRevision || 0) + 1;
                            state.background = await loadCanvasImage(url, fallbackUrl, expectedWidth, expectedHeight);
                            await redraw();
                            status.textContent = "Fondo actualizado";
                        } catch (error) { alert("No se pudo usar esta imagen: " + error.message); }
                        bg.disabled = false;
                    });
                    const boss = document.createElement("button");
                    boss.type = "button"; boss.textContent = "Añadir como jefe";
                    boss.addEventListener("click", async () => {
                        boss.disabled = true;
                        try {
                            state.manualRevision = (state.manualRevision || 0) + 1;
                            state.bosses.push(await loadCanvasImage(url, fallbackUrl, expectedWidth, expectedHeight));
                            await redraw();
                            status.textContent = "Jefe añadido";
                        } catch (error) { alert("No se pudo usar esta imagen: " + error.message); }
                        boss.disabled = false;
                    });
                    item.append(img, title, bg, boss);
                    results.appendChild(item);
                });
            } catch (error) { results.textContent = "No se pudo buscar en Dofuspedia: " + error.message; }
            finally { searchButton.disabled = false; searchButton.textContent = "Buscar"; }
        };

        searchButton.addEventListener("click", doSearch);
        query.addEventListener("keydown", event => { if (event.key === "Enter") doSearch(); });
        copyButton.addEventListener("click", async () => {
            try {
                const blob = await canvasBlob(canvas);
                if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") throw new Error("Este navegador no permite copiar imágenes. Usa Descargar PNG.");
                await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
                status.textContent = "Imagen copiada. Ya puedes pegarla.";
            } catch (error) {
                status.textContent = error.message || "No se pudo copiar la imagen.";
            }
        });
        downloadButton.addEventListener("click", async () => {
            try { downloadBlob(await canvasBlob(canvas), getFilename(state.event)); }
            catch (error) { status.textContent = error.message; }
        });
        state.redraw = redraw;
        try { await redraw(); }
        catch (error) { status.textContent = "No se pudo generar la imagen: " + error.message; }
    }

    async function generatePreview(event, card, button) {
        const original = button?.textContent;
        if (button) { button.disabled = true; button.textContent = "⏳ Preparando imagen…"; }
        try {
            let state = previewStates.get(String(event.id));
            if (!state) {
                state = { event, participants: [], background: null, bosses: [] };
                previewStates.set(String(event.id), state);
                try {
                    const found = await searchDofuspediaImages(event);
                    if (found.background?.url) {
                        try { state.background = await loadCanvasImage(found.background.url, found.background.fallbackUrl, found.background.width, found.background.height); }
                        catch (error) { console.warn("No se pudo cargar el fondo:", error); }
                    }
                    for (const boss of found.bosses || []) {
                        try { state.bosses.push(await loadCanvasImage(boss.url, boss.fallbackUrl, boss.width, boss.height)); }
                        catch (error) { console.warn("No se pudo cargar jefe:", error); }
                    }
                } catch (error) { console.warn("Imágenes de Dofuspedia no disponibles:", error); }
            }
            await renderInlinePreview(card, event, state);
        } catch (error) {
            console.error("Error preparando vista previa:", error);
            alert("No se pudo preparar la imagen: " + error.message);
        } finally {
            if (button) { button.disabled = false; button.textContent = original || "🖼️ Generar imagen"; }
        }
    }

    function addPreviewButtons() {
        const list = document.getElementById("eventsList");
        if (!list || typeof events === "undefined" || !Array.isArray(events)) return;
        list.querySelectorAll(".event-card").forEach(card => {
            const event = events.find(item => String(item.id) === String(card.dataset.eventId));
            if (!event) return;
            const state = previewStates.get(String(event.id));
            if (state) {
                card.querySelector(".event-image-generate")?.remove();
                const existing = card.querySelector(".event-image-preview");
                if (!existing) renderInlinePreview(card, event, state);
                else if (state.event !== event) {
                    state.event = event;
                    renderInlinePreview(card, event, state);
                }
                return;
            }
            if (card.querySelector(".event-image-generate")) return;
            const actions = card.querySelector(".event-actions");
            if (!actions) return;
            const button = document.createElement("button");
            button.type = "button";
            button.className = "share-event-button event-image-generate";
            button.textContent = "🖼️ Generar imagen";
            button.addEventListener("click", () => generatePreview(event, card, button));
            actions.appendChild(button);
        });
    }

    function readDraftEvent() {
        return {
            id: "__draft__",
            name: document.getElementById("eventName")?.value.trim() || "Actividad del gremio",
            type: document.getElementById("eventType")?.value || "other",
            event_date: document.getElementById("eventDate")?.value || new Date().toISOString().slice(0, 10),
            event_time: document.getElementById("eventTime")?.value || "21:00",
            capacity: Number(document.getElementById("eventCapacity")?.value || 8),
            description: document.getElementById("eventDescription")?.value.trim() || "",
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
        };
    }

    let draftSearchTimer = null;
    let draftSearchSequence = 0;
    let titleSuggestionTimer = null;
    let titleSuggestionSequence = 0;
    function getPresetTitleKey(value) {
        return normalizeTitle(value).slice(0, 180);
    }
    function isSafePresetImageUrl(value) {
        try { const url = new URL(String(value || "")); return url.protocol === "https:" ? url.href : null; }
        catch (_) { return null; }
    }
    async function loadVisualPreset(title) {
        const key = getPresetTitleKey(title);
        if (!key || typeof supabaseClient === "undefined") return null;
        try {
            const { data, error } = await supabaseClient.from("event_visual_presets")
                .select("background_url,boss_urls").eq("title_key", key).maybeSingle();
            if (error) throw error;
            if (!data) return null;
            const backgroundUrl = isSafePresetImageUrl(data.background_url);
            const bossUrls = Array.isArray(data.boss_urls) ? data.boss_urls.map(isSafePresetImageUrl).filter(Boolean).slice(0, 8) : [];
            const background = backgroundUrl ? await loadCanvasImage(backgroundUrl) : null;
            const bosses = [];
            for (const url of bossUrls) {
                try { bosses.push(await loadCanvasImage(url)); }
                catch (error) { console.warn("No se pudo recuperar un jefe guardado:", error); }
            }
            return { background, bosses };
        } catch (error) {
            console.warn("No se pudo consultar la configuración guardada del título:", error);
            return null;
        }
    }
    async function saveVisualPreset(event) {
        const title = cleanText(event?.name);
        const key = getPresetTitleKey(title);
        if (!key || typeof supabaseClient === "undefined") return;
        const state = previewStates.get(String(event?.id)) || previewStates.get("__draft__");
        if (!state) return;
        if (state.imageSearchPromise) { try { await state.imageSearchPromise; } catch (_) {} }
        const backgroundUrl = isSafePresetImageUrl(state.background?.src);
        const bossUrls = state.bosses.map(boss => isSafePresetImageUrl(boss?.src)).filter(Boolean).slice(0, 8);
        if (!backgroundUrl && !bossUrls.length) return;
        try {
            const { error } = await supabaseClient.from("event_visual_presets").upsert({
                title_key: key,
                title: title.slice(0, 180),
                background_url: backgroundUrl,
                boss_urls: bossUrls,
                updated_at: new Date().toISOString()
            }, { onConflict: "title_key" });
            if (error) throw error;
            console.log("💾 Configuración de fondo y jefes guardada para:", title);
        } catch (error) {
            console.warn("No se pudo guardar la configuración visual del título:", error);
        }
    }
    async function refreshDraftImages() {
        const state=previewStates.get("__draft__"); if(!state)return;
        state.event=readDraftEvent(); const sequence=++draftSearchSequence;
        const manualRevision=state.manualRevision||0;
        const status=document.querySelector("#eventImageGeneratorPreview .event-image-preview-status");
        if(!state.event.name||state.event.name.length<3){state.background=null;state.bosses=[];if(state.redraw)await state.redraw();if(status)status.textContent="Escribe el nombre para buscar imágenes en Dofuspedia";return}
        if(status)status.textContent="Comprobando configuración guardada…";
        const saved = await loadVisualPreset(state.event.name);
        if(sequence!==draftSearchSequence||![...previewStates.values()].includes(state))return;
        if(saved&&(saved.background||saved.bosses.length)&&(state.manualRevision||0)===manualRevision){
            state.background=saved.background;
            state.bosses=saved.bosses;
            if(state.redraw)await state.redraw();
            if(status)status.textContent="Configuración guardada recuperada para este título";
            return;
        }
        if(status)status.textContent="Buscando imágenes en Dofuspedia…";
        state.imageSearchFor=state.event.name;
        const pending=(async()=>{
            const found=await searchDofuspediaImages(state.event);
            if(sequence!==draftSearchSequence||![...previewStates.values()].includes(state)||(state.manualRevision||0)!==manualRevision)return null;
            state.background=found.background?.url?await loadCanvasImage(found.background.url,found.background.fallbackUrl,found.background.width,found.background.height):null;
            state.bosses=[];
            for(const boss of found.bosses||[]){try{state.bosses.push(await loadCanvasImage(boss.url,boss.fallbackUrl,boss.width,boss.height))}catch(error){console.warn("No se pudo cargar la imagen del jefe:",error)}}
            if(state.redraw)await state.redraw();
            if(status)status.textContent=found.background||found.bosses.length?"Imagen generada con recursos de Dofuspedia":"Imagen generada; no se encontraron imágenes para este título";
            return found;
        })();
        state.imageSearchPromise=pending;
        try{await pending}
        catch(error){console.warn("No se pudieron buscar imágenes para la vista previa:",error);if(status)status.textContent="Imagen generada sin fondo; puedes buscar imágenes manualmente"}
        finally{if(state.imageSearchPromise===pending)state.imageSearchPromise=null}
    }
    function openDraftPreview(){
        const host=document.getElementById("eventImageGeneratorPreview");if(!host)return;
        let state=previewStates.get("__draft__");
        if(state&&state.redraw){state.event=readDraftEvent();state.redraw().catch(error=>console.warn("No se pudo actualizar la vista previa:",error));refreshDraftImages();return}
        state={event:readDraftEvent(),participants:[],background:null,bosses:[]};previewStates.set("__draft__",state);
        renderInlinePreview(host,state.event,state).then(()=>{const query=host.querySelector(".share-image-query");if(query)query.placeholder="Ej. Mazmorra del Conde Kontatrás…";refreshDraftImages()}).catch(error=>console.error("No se pudo iniciar la vista previa:",error));
    }
    function updateDraftPreview(){
        const state=previewStates.get("__draft__");if(!state)return;
        const previousName=normalizeTitle(state.event?.name||"");
        state.event=readDraftEvent();
        if(state.redraw)state.redraw().catch(error=>console.warn("No se pudo actualizar la vista previa:",error));
        const titleChanged=normalizeTitle(state.event.name||"")!==previousName;
        if(titleChanged){
            clearTimeout(draftSearchTimer);
            draftSearchTimer=setTimeout(refreshDraftImages,500);
        }
    }
    function closeDraftPreview(){
        clearTimeout(draftSearchTimer);draftSearchSequence++;
        const host=document.getElementById("eventImageGeneratorPreview");
        if(host)host.innerHTML="";
        previewStates.delete("__draft__");
    }
    let titleJsonpSequence=0;
    function requestTitleJsonp(params){
        return new Promise((resolve,reject)=>{
            const callback="__dofuspediaTitleSearch"+(++titleJsonpSequence),script=document.createElement("script");
            params.set("callback",callback);params.set("format","json");
            const cleanup=()=>{delete window[callback];script.remove();clearTimeout(timer)};
            const timer=setTimeout(()=>{cleanup();reject(new Error("Tiempo de espera agotado al consultar Dofuspedia"))},9000);
            window[callback]=data=>{cleanup();resolve(data)};
            script.onerror=()=>{cleanup();reject(new Error("No se pudo conectar con la API de Dofuspedia"))};
            script.src=API+"?"+params.toString();document.head.appendChild(script);
        });
    }
    async function searchEventTitleSuggestions(term){
        const query=cleanText(term).replace(/\s+/g," ");
        const params=new URLSearchParams({action:"opensearch",search:query,namespace:"0",limit:"8",profile:"normal-subphrases"});
        const data=await requestTitleJsonp(params);
        let titles=Array.isArray(data?.[1])?data[1].filter(Boolean):[];
        if(!titles.length){
            const fallback=new URLSearchParams({action:"query",list:"search",srsearch:query,srwhat:"title",srnamespace:"0",srlimit:"8"});
            const result=await requestTitleJsonp(fallback);titles=(result.query?.search||[]).map(page=>page.title).filter(Boolean);
        }
        return [...new Set(titles)].slice(0,8);
    }
    function setupTitleSuggestions(){
        const input=document.getElementById("eventName"),list=document.getElementById("eventNameSuggestions");if(!input||!list)return;
        const hide=()=>{list.innerHTML="";list.classList.remove("is-visible")};
        input.addEventListener("input",()=>{
            const term=cleanText(input.value);clearTimeout(titleSuggestionTimer);const sequence=++titleSuggestionSequence;
            if(term.length<3){hide();return}
            titleSuggestionTimer=setTimeout(async()=>{
                try{
                    const titles=await searchEventTitleSuggestions(term);if(sequence!==titleSuggestionSequence)return;list.innerHTML="";
                    titles.forEach(title=>{const option=document.createElement("button");option.type="button";option.className="event-name-suggestion";option.textContent=title;option.setAttribute("role","option");option.addEventListener("click",()=>{input.value=title;hide();updateDraftPreview();input.dispatchEvent(new Event("change",{bubbles:true}))});list.appendChild(option)});
                    if(titles.length)list.classList.add("is-visible");else hide();
                }catch(error){console.warn("No se pudieron cargar sugerencias de Dofuspedia:",error);hide()}
            },250);
        });
        input.addEventListener("keydown",event=>{if(event.key==="Escape")hide()});
        document.addEventListener("click",event=>{if(event.target!==input&&!list.contains(event.target))hide()});
    }
    function getDiscordBackgroundBounds(image) {
        const full={x:0,y:0,width:image.width,height:image.height};
        try{
            const maxSide=256,scale=Math.min(1,maxSide/Math.max(image.width,image.height));
            const width=Math.max(1,Math.round(image.width*scale)),height=Math.max(1,Math.round(image.height*scale));
            const sample=document.createElement("canvas");sample.width=width;sample.height=height;
            const ctx=sample.getContext("2d",{willReadFrequently:true});ctx.drawImage(image,0,0,width,height);
            const pixels=ctx.getImageData(0,0,width,height).data;
            const rowCounts=new Uint16Array(height),colCounts=new Uint16Array(width);
            for(let y=0;y<height;y++)for(let x=0;x<width;x++){
                const i=(y*width+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];
                if(a>24&&(r+g+b)/3>28){rowCounts[y]++;colCounts[x]++;}
            }
            const rowThreshold=Math.max(2,Math.round(width*.012)),colThreshold=Math.max(2,Math.round(height*.012));
            let top=0,bottom=height-1,left=0,right=width-1;
            while(top<bottom&&rowCounts[top]<rowThreshold)top++;
            while(bottom>top&&rowCounts[bottom]<rowThreshold)bottom--;
            while(left<right&&colCounts[left]<colThreshold)left++;
            while(right>left&&colCounts[right]<colThreshold)right--;
            const cropWidth=right-left+1,cropHeight=bottom-top+1;
            if(cropWidth<width*.18||cropHeight<height*.18)return full;
            if(cropWidth>width*.985&&cropHeight>height*.985)return full;
            return{x:left/scale,y:top/scale,width:cropWidth/scale,height:cropHeight/scale};
        }catch(error){console.warn("No se pudieron detectar los márgenes del fondo:",error);return full;}
    }

    function drawDiscordThumbnailBackground(ctx,image,size) {
        const bounds=getDiscordBackgroundBounds(image);
        const scale=Math.max(size/bounds.width,size/bounds.height);
        const sw=size/scale,sh=size/scale;
        const sx=bounds.x+(bounds.width-sw)/2,sy=bounds.y+(bounds.height-sh)/2;
        ctx.drawImage(image,sx,sy,sw,sh,0,0,size,size);
    }

    async function exportDiscordThumbnail(eventId) {
        const state=previewStates.get(String(eventId));
        if(!state)return null;
        if(state.imageSearchPromise)try{await state.imageSearchPromise}catch{}
        const event=state.event||{};
        if(normalizeTitle(state.imageSearchFor||"")!==normalizeTitle(event.name||"")){
            const found=await searchDofuspediaImages(event);
            state.imageSearchFor=event.name;
            state.background=found.background?.url?await loadCanvasImage(found.background.url,found.background.fallbackUrl,found.background.width,found.background.height):null;
            state.bosses=[];
            for(const boss of found.bosses||[]){try{state.bosses.push(await loadCanvasImage(boss.url,boss.fallbackUrl,boss.width,boss.height))}catch(error){console.warn("No se pudo cargar el jefe para Discord:",error)}}
        }
        if(!state.background&&!state.bosses.length)return null;
        const size=384,canvas=document.createElement("canvas");canvas.width=size;canvas.height=size;
        const ctx=canvas.getContext("2d");
        const gradient=ctx.createLinearGradient(0,0,size,size);
        gradient.addColorStop(0,"#29231c");gradient.addColorStop(.55,"#1b1b1b");gradient.addColorStop(1,"#111820");
        ctx.fillStyle=gradient;ctx.fillRect(0,0,size,size);
        if(state.background)drawDiscordThumbnailBackground(ctx,state.background,size);
        ctx.fillStyle="rgba(10,12,16,.16)";ctx.fillRect(0,0,size,size);
        const bosses=state.bosses.filter(Boolean).slice(0,3),count=bosses.length;
        bosses.forEach((boss,index)=>{
            const slotWidth=count===1?size*.66:size/count*.88,maxHeight=size*.88;
            const scale=Math.min(slotWidth/boss.width,maxHeight/boss.height);
            const width=boss.width*scale,height=boss.height*scale;
            const slotX=count===1?size*.32:index*(size/count)+(size/count-slotWidth)/2;
            const x=slotX+(slotWidth-width)/2,y=(size-height)/2+size*.025;
            ctx.save();ctx.shadowColor="rgba(0,0,0,.72)";ctx.shadowBlur=18;ctx.shadowOffsetY=6;
            ctx.drawImage(boss,x,y,width,height);ctx.restore();
        });
        const blob=await canvasBlob(canvas),buffer=await blob.arrayBuffer(),bytes=new Uint8Array(buffer);
        let binary="";
        for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
        return btoa(binary);
    }

    function promoteDraft(event) {
        const state = previewStates.get("__draft__");
        if (!state || !event?.id) return;
        previewStates.delete("__draft__");
        state.event = event;
        previewStates.set(String(event.id), state);
        const host = document.getElementById("eventImageGeneratorPreview");
        host?.querySelector(".event-image-preview")?.remove();
    }

    async function generateCreatedEvent(eventId) {
        const event = typeof events !== "undefined" && Array.isArray(events)
            ? events.find(item => String(item.id) === String(eventId)) : null;
        if (!event) return;
        const state = previewStates.get(String(eventId));
        if (!state) return;
        const card = document.querySelector('.event-card[data-event-id="' + CSS.escape(String(eventId)) + '"]');
        if (!card) return;
        await renderInlinePreview(card, event, state);
    }

    const list = document.getElementById("eventsList");
    if (list) new MutationObserver(addPreviewButtons).observe(list, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", addPreviewButtons);
    window.addEventListener("load", () => setTimeout(addPreviewButtons, 500));
    window.addEventListener("calendar:event-created", event => generateCreatedEvent(event.detail?.eventId));
    window.EventImageEditor = { openDraftPreview, updateDraftPreview, closeDraftPreview, promoteDraft, exportDiscordThumbnail, savePreset: saveVisualPreset, searchFileSuggestions };
    setupTitleSuggestions();
    ["eventName", "eventType", "eventDate", "eventTime", "eventCapacity", "eventDescription"].forEach(id => {
        const field = document.getElementById(id);
        field?.addEventListener("input", updateDraftPreview);
        field?.addEventListener("change", updateDraftPreview);
    });
    setTimeout(addPreviewButtons, 1200);
    console.log("🖼️ Editor de imágenes disponible en el formulario y en las actividades publicadas.");
})();