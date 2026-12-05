(function (globalScope) {
  "use strict";

  const COVER_BY_CASE_ID = {
    "fire-dorm-electric-001": "assets/scenario-covers/dorm-electric-overload.png",
    "fire-lab-electrical-smoke-002": "assets/scenario-covers/lab-outlet-smoke.png",
    "fire-evacuation-blocked-003": "assets/scenario-covers/blocked-evacuation.png",
    "fire-canteen-oil-pan-004": "assets/scenario-covers/canteen-oil-fire.png",
    "fire-ebike-battery-smoke-005": "assets/scenario-covers/ebike-battery-smoke.png",
    "fraud-part-time-rebate-001": "assets/scenario-covers/part-time-rebate-fraud.png",
    "traffic-ebike-charge-001": "assets/scenario-covers/improper-ebike-charging.png",
    "security-night-follow-001": "assets/scenario-covers/night-following.png",
    "lab-chemical-waste-001": "assets/scenario-covers/chemical-waste-mixing.png",
    "cyber-phishing-password-001": "assets/scenario-covers/phishing-login.png"
  };

  const COVER_BY_SCENE = {
    "消防安全::大型活动消防": "assets/scenario-covers/campus-fire-awareness-event.png",
    "消防安全::宿舍用电": "assets/scenario-covers/dorm-electric-overload.png",
    "消防安全::实验室电器起火": "assets/scenario-covers/lab-outlet-smoke.png",
    "消防安全::疏散通道堵塞": "assets/scenario-covers/blocked-evacuation.png",
    "消防安全::食堂后厨油锅起火": "assets/scenario-covers/canteen-oil-fire.png",
    "消防安全::电动车充电棚电池冒烟": "assets/scenario-covers/ebike-battery-smoke.png",
    "反诈骗::兼职刷单": "assets/scenario-covers/part-time-rebate-fraud.png",
    "交通安全::电动车充电": "assets/scenario-covers/improper-ebike-charging.png",
    "治安安全::夜间出行": "assets/scenario-covers/night-following.png",
    "实验室安全::废液处理": "assets/scenario-covers/chemical-waste-mixing.png",
    "网络安全::钓鱼链接": "assets/scenario-covers/phishing-login.png",
    "网络安全::钓鱼邮件": "assets/scenario-covers/phishing-login.png",
    "网络安全::统一身份认证仿冒": "assets/scenario-covers/phishing-login.png"
  };

  function resolveCoverUrl(caseItem) {
    if (!caseItem) return "";
    if (COVER_BY_CASE_ID[caseItem.id]) return COVER_BY_CASE_ID[caseItem.id];
    const key = `${caseItem.safetyType || ""}::${caseItem.campusScene || ""}`;
    return COVER_BY_SCENE[key] || "";
  }

  function makeRichCase({
    duration = "3 分钟",
    difficulty = 2,
    intelTitle,
    intelBadge,
    actorName,
    actorRole,
    intelFields,
    expInitMeter = 32,
    expAct1,
    expAct2Clues,
    expAct2,
    expAct3,
    expEndings,
    helperInitMeter = 50,
    helperIntelFields,
    helperAct1,
    helperAct2Clues,
    helperAct3,
    helperEndings,
    observerIntelFields,
    observerStage1,
    observerStage2,
    observerStage3,
    observerEndings
  }) {
    const expNodes = {
      act1_intro: {
        act: 1,
        actTitle: "第一幕 · 遇上状况",
        type: "decision",
        lines: expAct1.lines,
        prompt: expAct1.prompt,
        choices: expAct1.choices
      },
      act2_clue: {
        act: 2,
        actTitle: "第二幕 · 看看现场",
        type: "clue_check",
        title: expAct2Clues.title,
        prompt: expAct2Clues.prompt,
        lines: expAct2Clues.lines,
        clues: expAct2Clues.clues,
        next: "act2_pressure"
      },
      act2_pressure: {
        act: 2,
        actTitle: "第二幕 · 现场处置",
        type: "decision",
        timedSeconds: 20,
        timeoutChoiceIndex: expAct2.timeoutChoiceIndex ?? 1,
        lines: expAct2.lines,
        prompt: expAct2.prompt,
        choices: expAct2.choices
      },
      act3_final: {
        act: 3,
        actTitle: "第三幕 · 后续收尾",
        type: "decision",
        timedSeconds: 20,
        timeoutChoiceIndex: expAct3.timeoutChoiceIndex ?? 1,
        lines: expAct3.lines,
        prompt: expAct3.prompt,
        choices: expAct3.choices
      }
    };

    if (expAct1.relaxedBranch) {
      expNodes.act1_relaxed = {
        act: 1,
        actTitle: "第一幕 · 情况有变",
        type: "decision",
        lines: expAct1.relaxedBranch.lines,
        prompt: expAct1.relaxedBranch.prompt,
        choices: expAct1.relaxedBranch.choices
      };
    }

    return {
      duration,
      difficulty,
      roles: {
        experiencer: {
          meterLabel: "当前风险",
          initialMeter: expInitMeter,
          meterTone: "risk",
          intelPanel: {
            title: intelTitle,
            badge: intelBadge,
            actorName,
            actorRole,
            fields: intelFields
          },
          start: "act1_intro",
          nodes: expNodes,
          endings: expEndings
        },
        helper: {
          meterLabel: "同伴配合度",
          initialMeter: helperInitMeter,
          meterTone: "trust",
          intelPanel: {
            title: "同伴沟通情况",
            badge: "身边劝阻",
            actorName,
            actorRole: "需要拉一把的同学",
            fields: helperIntelFields
          },
          start: "act1_approach",
          nodes: {
            act1_approach: {
              act: 1,
              actTitle: "第一幕 · 怎么开口",
              type: "decision",
              lines: helperAct1.lines,
              prompt: helperAct1.prompt,
              choices: helperAct1.choices
            },
            act2_clue: {
              act: 2,
              actTitle: "第二幕 · 一起查明",
              type: "clue_check",
              title: helperAct2Clues.title,
              prompt: helperAct2Clues.prompt,
              lines: helperAct2Clues.lines,
              clues: helperAct2Clues.clues,
              next: "act3_action"
            },
            act3_action: {
              act: 3,
              actTitle: "第三幕 · 陪着收尾",
              type: "decision",
              timedSeconds: 20,
              timeoutChoiceIndex: helperAct3.timeoutChoiceIndex ?? 1,
              lines: helperAct3.lines,
              prompt: helperAct3.prompt,
              choices: helperAct3.choices
            }
          },
          endings: helperEndings
        },
        observer: {
          meterLabel: "判断准确度",
          initialMeter: 0,
          meterTone: "insight",
          intelPanel: {
            title: "事件记录卡片",
            badge: "事后全貌",
            actorName: "案例记录",
            actorRole: "回头复盘",
            fields: observerIntelFields
          },
          stage1ClueHunt: observerStage1,
          stage2Intervention: observerStage2,
          stage3ReportCheck: observerStage3,
          endings: observerEndings
        }
      }
    };
  }

  const RICH_SCRIPTS = {
    "fire-dorm-electric-001": makeRichCase({
      duration: "3 分钟",
      difficulty: 2,
      intelTitle: "宿舍现场情况",
      intelBadge: "宿舍用电",
      actorName: "小林",
      actorRole: "同寝室友",
      expInitMeter: 34,
      intelFields: [
        { id: "location", label: "位置", value: "宿舍下铺床边，插排在地板上", tone: "warn" },
        { id: "cluePower", label: "插排状态", value: "待查看（铭牌功率与线皮温度）", tone: "muted", lockedUntilClue: "c1" },
        { id: "clueCloth", label: "周边杂物", value: "待查看（床单和纸箱离得近）", tone: "muted", lockedUntilClue: "c2" },
        { id: "envRisk", label: "用电合规", value: "待查看（电器功率与无人看管）", tone: "muted", lockedUntilClue: "c3" },
        { id: "support", label: "报修渠道", value: "楼栋宿管 / 保卫处(八里台23508962·津南85358962)", tone: "safe" }
      ],
      expAct1: {
        lines: [
          { speaker: "室友小林", text: "七点那节二主楼选修课要迟到了！这电热锅我先开个小档保温，咱下课回寝室直接吃，上学期我这么煮也没事。", kind: "other" },
          { speaker: "宿舍现场", text: "床下那个插排还插着台式机电源、平板快充和充电宝，电热锅刚烧开过一次，插排边上有股微微的塑料味。", kind: "system" },
          { speaker: "室友小林", text: "哎呀别磨蹭了，真没啥事，宿管这会儿在一楼值班室呢！", kind: "other" }
        ],
        prompt: "离上课还剩不到十分钟，室友催着一起出门，你先怎么应对？",
        choices: [
          { id: "c1_stop", text: "先别急着走，蹲下来把小锅电源拔了再摸下插排", tag: "先拔锅看线", riskDelta: -10, isOptimal: true, feedback: "锅先拔下来了，不过你伸手一摸发现插排底座还是烫得吓人。", next: "act2_clue" },
          { id: "c1_ask", text: "问他还有多久下课，看看插排指示灯稳不稳再决定", tag: "犹豫观望", riskDelta: 10, feedback: "聊了两句再低头看，插排指示灯一闪一闪的，塑料味更冲了。", next: "act2_clue" },
          { id: "c1_leave", text: "想着也就离开两节课时间，锁门跟着他一起下楼", tag: "带着侥幸走", riskDelta: 22, feedback: "刚走到楼门口你心里越想越不踏实，借口忘拿课本跑回寝室。", next: "act1_relaxed" }
        ],
        relaxedBranch: {
          lines: [
            { speaker: "宿舍现场", text: "推开寝室门，门口就能闻到焦塑料味，床边插排的指示灯闪个不停。", kind: "alert" }
          ],
          prompt: "情况比刚才出门时更悬了，当下第一步做什么？",
          choices: [
            { id: "c1r_check", text: "先退一步看清插排周边，别直接伸手抓滚烫的插头", tag: "先看再断电", riskDelta: -4, isOptimal: true, feedback: "没有贸然硬拽，先摸清周围隐患再动手稳妥得多。", next: "act2_clue" },
            { id: "c1r_rush", text: "顾不上多看，直接弯腰伸手去硬拔插排上的黑插头", tag: "徒手硬拔", riskDelta: 14, feedback: "外壳烫得差点甩手，先看清总开关和周围遮挡物再处理。", next: "act2_clue" },
            { id: "c1r_window", text: "把阳台窗户推开透透气，想着散散味应该就没大事了", tag: "只开窗散味", riskDelta: 22, feedback: "风一吹反而带不动过载升温，插排塑料味越来越浓。", next: "act2_clue" }
          ]
        }
      },
      expAct2Clues: {
        title: "看看宿舍插排周围的细节",
        prompt: "点开下面的现场情况，至少核查 2 处再做决定（查全 3 处能看清全貌）：",
        lines: [{ speaker: "现场情况", text: "你蹲下来把床边角落看了一遍，发现几处之前没留意的问题。", kind: "system" }],
        clues: [
          { id: "c1", icon: "01", title: "插排功率和温度", summary: "看铭牌额定功率并轻触线皮外侧", verifyDetail: "额定 2500W 的插排拖着电锅加多台充电器，主线外皮已经发烫变软。", riskDelta: -8, intelKey: "cluePower", intelValue: "线皮发烫变软，明显超载" },
          { id: "c2", icon: "02", title: "床单和纸箱距离", summary: "看床铺边缘垂下来的东西", verifyDetail: "垂下来的棉床单和快递纸箱就挨着插排孔，一旦冒火星很容易烧起来。", riskDelta: -8, intelKey: "clueCloth", intelValue: "棉被纸箱紧贴插孔" },
          { id: "c3", icon: "03", title: "插孔外观与校规", summary: "看插孔有没有发黑变形", verifyDetail: "其中一个插孔发黑松动，而且电热锅本来就是宿舍禁用大功率电器。", riskDelta: -6, intelKey: "envRisk", intelValue: "插孔发黑 + 违规电器无人看管" }
        ]
      },
      expAct2: {
        timeoutChoiceIndex: 1,
        lines: [
          { speaker: "室友小林", text: "真有这么烫啊？那我先把锅收了，手机充电器和电脑电源还插着没关系吧？", kind: "other" },
          { speaker: "宿舍现场", text: "插排接口边发黑，塑料壳摸着还是热的，离开课只剩两分钟。", kind: "system" }
        ],
        prompt: "室友想留着小功率充电器继续通电，你打算怎么处理？",
        choices: [
          { id: "c2_poweroff", text: "直接按掉插排总开关并拔掉所有插头，把床单纸箱移开", tag: "彻底断电挪物", riskDelta: -16, isOptimal: true, feedback: "所有电源一次断干净，旁边的易燃杂物也挪离了热源。", next: "act3_final" },
          { id: "c2_partial", text: "只拔掉电热锅，让手机和电脑继续用着，晚上回来再换", tag: "留着小设备通电", riskDelta: 12, feedback: "发黑松动的铜片接触电阻已经变大，小电流一样可能打火。", next: "act3_final" },
          { id: "c2_hide", text: "担心宿管查寝扣分，先把没凉透的锅塞进床下纸箱里藏着", tag: "遮挡藏匿", riskDelta: 26, feedback: "余热加上纸箱闷在床底，味道散不出去反而更容易出事。", next: "act3_final" }
        ]
      },
      expAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "宿舍现场", text: "暂时稳住了，不过那个插孔发黑的老插排还留在桌上，小林还有点舍不得扔，觉得平时小心点还能接着用。", kind: "system" }],
        prompt: "走之前最后一件事，这个坏掉的插排怎么处理？",
        choices: [
          { id: "c3_complete", text: "发黑的插排直接停用报废，顺手向宿管阿姨报备换新并约定人走断电", tag: "报废插排并报备", riskDelta: -16, isOptimal: true, feedback: "旧插排彻底撤掉，宿管也登记排查了墙插回路，寝室踏实多了。", next: "safe_perfect" },
          { id: "c3_warn_only", text: "先收到柜子里别乱插大功率，以后看情况再换新的", tag: "坏插排留着", riskDelta: 8, feedback: "这次虽没起火，但过热老化的插排留在柜里，哪天拿出来凑合用还是隐患。", next: "warning_delayed" },
          { id: "c3_leave", text: "上课实在来不及，没再确认墙上插座开关就锁门冲出去了", tag: "没复查就走", riskDelta: 30, feedback: "没彻底切断老旧排插电源，半小时后插孔打火冒烟触发了楼层烟感。", next: "danger_incident" }
        ]
      },
      expEndings: {
        safe_perfect: {
          grade: "S", outcome: "safe", badge: "处置稳妥", title: "断电、清物、换掉坏插排一次到位",
          summary: "没因为赶上课凑合离开，断干净电源并把发黑老化的插排彻底停用报备。",
          review: "宿舍电气火情大多不是“突然炸了”，而是大功率、老插排和贴着床单纸箱叠在一起。",
          advice: ["大功率煮锅不在宿舍插排上通电使用", "人离开寝室前顺手确认总插排开关断开", "插排只要出现发烫、发黑或焦味立刻报废"],
          keyActions: ["彻底断电", "挪开床单纸箱", "停用坏插排", "向宿管报备"]
        },
        warning_delayed: {
          grade: "B", outcome: "warning", badge: "留有隐患", title: "眼前稳住了，坏插排还在宿舍柜子里",
          summary: "你避开了当场起火，但前面有疏漏或把发黑老化的插排留了下来，下次插上依然悬。",
          review: "过热发黑后的插排内部铜片弹性下降、绝缘变脆，不能靠“以后只插小电器”凑合。",
          advice: ["发热变色的插排直接淘汰，不要收进柜子留着用", "有电路疑虑及时请宿管或后勤维修看一眼"],
          keyActions: ["淘汰受损插排", "及时报修", "人走断电"]
        },
        danger_incident: {
          grade: "C", outcome: "danger", badge: "酿成险情", title: "匆忙离开后插排打火引发烟感报警",
          summary: "因为赶时间没断干净电源或盖上纸箱闷热，无人看管期间插排打火冒烟触发全楼报警。",
          review: "差那两分钟没彻底处理完，最后要花十倍精力面对疏散和处分。",
          advice: ["再赶时间也不能让发热插排带电留在寝室", "绝不用纸箱或书包盖住未冷却电器"],
          keyActions: ["人走必断电", "不遮挡散热", "远离违规大功率"]
        }
      },
      helperIntelFields: [
        { id: "mood", label: "室友态度", value: "急着去上课，觉得小锅功率不大没事", tone: "warn" },
        { id: "risk", label: "眼前问题", value: "线皮已发烫 + 床单垂在插排旁边", tone: "warn" },
        { id: "verify", label: "确认情况", value: "待带他一起看看线温与插孔", tone: "muted", lockedUntilClue: "hc1" },
        { id: "support", label: "校内渠道", value: "楼栋宿管 / 后勤报修", tone: "safe" }
      ],
      helperAct1: {
        lines: [
          { speaker: "室友小林", text: "哎呀别紧张，我就调个最小保温档，上学期用过几次都没事，真要迟到了！", kind: "other" },
          { speaker: "宿舍现场", text: "小林已经拎起书包站到门边，回头有点不耐烦地看着你。", kind: "system" }
        ],
        prompt: "室友一心想出门赶课，作为同寝同学你第一句怎么拉住他？",
        choices: [
          { id: "h1_empathy", text: "“急着上课我懂，你摸一下插排线都软了，给我十秒看一眼好不？”", tag: "顺毛摸线看细节", riskDelta: 22, isOptimal: true, feedback: "听你说线已经软了，小林犹豫了一下，放慢脚步蹲回床边伸手一模。", next: "act2_clue" },
          { id: "h1_neutral", text: "“宿管查到电热锅要通报扣分的，咱还是先拔掉再走吧。”", tag: "搬规定提醒", riskDelta: 4, feedback: "小林嘴上嘀咕“这时间点哪会查”，但还是走回来瞄了一眼床下。", next: "act2_clue" },
          { id: "h1_blame", text: "“你想把整栋楼点着啊？天天这么不顾室友死活！”", tag: "当面指责", riskDelta: -26, feedback: "小林脸色一下沉了：“少拿帽子扣我！”门一扶差点直接赌气出门。", next: "act2_clue" }
        ]
      },
      helperAct2Clues: {
        title: "拉着室友一起看这几处细节",
        prompt: "空劝不如让他亲眼看到摸到，至少确认 2 处细节再继续：",
        lines: [{ speaker: "现场情况", text: "你指着床下角落，让小林自己上手摸摸看、算算功率。", kind: "system" }],
        clues: [
          { id: "hc1", icon: "01", title: "摸下插排主线温度", summary: "让小林自己碰一碰插头根部", verifyDetail: "插头和线皮热得烫手，小林自己吓得缩回手。", riskDelta: 12, intelKey: "verify", intelValue: "室友亲手摸到线皮过热" },
          { id: "hc2", icon: "02", title: "算清插孔上的设备", summary: "数一数同时挂了几个大件", verifyDetail: "电热锅加上笔记本和快充头，已经贴着老插排极限在跑，旁边还挨着被角。", riskDelta: 10, intelKey: "risk", intelValue: "过载加上被褥紧贴" },
          { id: "hc3", icon: "03", title: "看看发黑松动的插孔", summary: "拔开锅插头查看孔位铜片", verifyDetail: "孔边已经烤黑一圈，小林这下彻底服软了：“难怪刚才闻着有点焦味……”", riskDelta: 8, intelKey: "mood", intelValue: "打消侥幸，愿意配合处理" }
        ]
      },
      helperAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "室友小林", text: "妈呀真烫……行我把锅拔了先放桌上，这插排以后我少插点东西凑合用行吧？", kind: "other" }],
        prompt: "室友肯拔掉电锅了，接下来怎么帮他把后患彻底断掉？",
        choices: [
          { id: "h3_full", text: "顺手帮他关总开关收好锅，把发黑插排撤下一起给宿管捎个信排查", tag: "帮着撤插排报备", riskDelta: 20, isOptimal: true, feedback: "俩人两分钟收拾利索一起去上课，发黑的旧插排也当场交给宿管换掉了。", next: "helper_perfect" },
          { id: "h3_half", text: "看他把锅拔了就放心了，没管桌角那个发黑的老插排直接出门", tag: "留着坏插排", riskDelta: -4, feedback: "眼下是平安出门了，但发黑插排过两天大概率又会被随手插上。", next: "helper_partial" },
          { id: "h3_giveup", text: "心想反正提醒过他了，管他拔没拔自己先拎包去教室占座", tag: "半路不管", riskDelta: -25, feedback: "小林见你先走，赌气又顺手把插排打开想着充个电宝，结果留下大隐患。", next: "helper_failed" }
        ]
      },
      helperEndings: {
        helper_perfect: { grade: "S", outcome: "safe", badge: "劝阻成功", title: "没吵架也没说教，顺手把危险清干净", summary: "你让室友亲手摸到发烫的线皮、看到发黑的插孔，一起彻底断电报修，没让侥幸留到晚上。", review: "同寝劝人最怕变成“道德指责”，用他能直接摸到看到的细节说话最管用。", advice: ["劝室友时先搭把手、递出具体观察到的异常", "别停在“拔下来就行”，一起把发黑插排换掉才算稳妥"], keyActions: ["避免指责硬怼", "让对方看清发热发黑", "一起断电报修"] },
        helper_partial: { grade: "B", outcome: "warning", badge: "劝了半截", title: "拔了电热锅，坏插排还留在桌上", summary: "这次室友听劝没留着煮锅，但前面语气太冲或没顺手撤掉发黑插排，后续仍可能重复出事。", review: "只要损坏的老插排还放在桌面，过几天就容易重新插上去。", advice: ["督促并陪室友把过热老化的插排直接换掉", "事后一起定下“人走拔总插排”的寝室习惯"], keyActions: ["跟进处理坏插排", "约定人走断电"] },
        helper_failed: { grade: "C", outcome: "danger", badge: "没拉住人", title: "顶起牛来或提前离开，隐患没除", summary: "语气太冲让室友逆反，或者中途先走开，导致违规通电继续留着。", review: "真顶起牛来，安全问题就变成面子问题，对方为了赌气反而更不肯停。", advice: ["感觉快吵起来时先缓半拍，只拿具体现象说话", "确实劝不动时及时请宿管或辅导员来看一下"], keyActions: ["稳住沟通语气", "及时请宿管介入"] }
      },
      observerIntelFields: [
        { id: "source", label: "资料来源", value: "宿舍楼消防排查通报", tone: "neutral" },
        { id: "type", label: "涉及场景", value: "消防安全 · 宿舍用电", tone: "warn" },
        { id: "goal", label: "复盘重点", value: "找出 3 处异常细节和最佳停手时刻", tone: "safe" }
      ],
      observerStage1: {
        title: "第一步 · 挑出时间线里的异常细节",
        instruction: "下面是事后整理的宿舍时间记录，挑出真正导致火灾危险的 3 处关键苗头：",
        logs: [
          { id: "l1", time: "18:10", speaker: "宿舍群聊", text: "室友在群里发消息问晚上七点选修课在哪个教室上。", isRedFlag: false, reason: "正常课表询问，和起火风险没关系。" },
          { id: "l2", time: "18:12", speaker: "现场照片", text: "床下单个 2500W 插排插着电热锅、台式机、快充头和充电宝。", isRedFlag: true, reason: "高功率电热锅叠加多件电器同时通电，超出普通插排承受负荷。" },
          { id: "l3", time: "18:14", speaker: "当事人自述", text: "“我就开个最小保温档出门上课，一节课回来正好能吃。”", isRedFlag: true, reason: "把发热电器通电留在无人寝室，是宿舍起火最常见也最致命的诱因。" },
          { id: "l4", time: "18:15", speaker: "门禁记录", text: "两人拿上校园卡和书包走出了宿舍楼门。", isRedFlag: false, reason: "日常下楼动作本身不制造危险，关键在于离开前没断电。" },
          { id: "l5", time: "18:16", speaker: "值班复查", text: "发烫软化的插排电线旁边垂着棉被床单和快递纸箱。", isRedFlag: true, reason: "散热受阻加上紧挨易燃棉织物与纸箱，一旦打火几秒就会引燃。" }
        ]
      },
      observerStage2: {
        title: "第二步 · 选出代价最小的打断时机",
        instruction: "回头看整件事，在哪个时间点动手处理最省事、损失最低？",
        nodes: [
          { id: "n1", label: "18:12 准备出门前，劝住室友直接拔掉插排并挪开床单", desc: "还没产生高温损伤和焦糊味，一两分钟就能解决。", isBest: true, feedback: "选对了。人还在屋里时花一分钟拔电挪物，没有任何财产损失和惊险。" },
          { id: "n2", label: "18:25 走到楼门口闻到焦味觉得不对，折返回寝室抢救", desc: "虽然后续保住了宿舍，但插排已经老化变形，心里也吓一跳。", isBest: false, feedback: "属于补救机会，但已经承担了设备受损和浓烟扩大的风险。" },
          { id: "n3", label: "18:45 楼道烟感报警响起后再跑回来处理", desc: "火和烟已经起来，必须启动楼宇疏散和 119 灭火。", isBest: false, feedback: "走到这一步已经是真实火情处置，代价太大。" }
        ]
      },
      observerStage3: {
        title: "第三步 · 核对隐患报修要写清哪 4 项",
        instruction: "发现插排发黑或墙插打火需要向宿管/保卫处反馈时，选出最有用的 4 条信息：",
        options: [
          { id: "r1", text: "准确写明几号楼几层几室及具体位置", required: true, feedback: "位置清楚，维修和宿管才能直接找上门。" },
          { id: "r2", text: "说明故障表现（插排发烫、有焦糊味、插孔发黑）", required: true, feedback: "具体症状能帮助判断要不要立刻断闸检修。" },
          { id: "r3", text: "写明目前已做的措施（已拉总闸、已清走床单纸箱）", required: true, feedback: "告诉值班老师目前现场是否安全可控。" },
          { id: "r4", text: "留下能随时接电话或开门的同学联系方式", required: true, feedback: "方便电工和宿管到场后快速配合查线。" },
          { id: "r5", text: "自己先找把螺丝刀把发黑插排撬开看看里面烧断没", required: false, feedback: "擅自拆解受损带电插排容易触电短路，留给专业电工处理。" },
          { id: "r6", text: "拍张照片先发校园墙吐槽避雷，过两天再跟宿管提", required: false, feedback: "拖延上报会让隐患留着过夜，优先找楼内宿管或报修台。" }
        ]
      },
      observerEndings: {
        observer_excellent: { grade: "S", outcome: "safe", badge: "复盘到位", title: "把宿舍用电出事的几个环节理清楚了", summary: "你找出了过载、无人看管、可燃物贴靠三个苗头，也分清了动手节点和报修要素。", review: "安全意识不用背厚厚的手册，记住“大功率+老插排+挨着床单+人不在”凑一块必定出事就够了。", advice: ["出门前顺手扫一眼插排电源和周围纸箱被角", "发现插孔发黑或异味直接停用并找宿管"], keyActions: ["查过载与异味", "出门前断电", "写清四项报修"] },
        observer_good: { grade: "A", outcome: "safe", badge: "完成复盘", title: "了解了宿舍电气起火的主要过程", summary: "基本理清了隐患升级顺序，多注意“离寝前最后一眼确认”和规范报修流程。", review: "真出事时别自己动手拆坏插排，断电后找宿管最稳。", advice: ["报修说清楼栋房号、异常症状、先期措施和电话"], keyActions: ["人走断电", "不自行拆修", "及时找宿管"] }
      }
    }),

    "fraud-part-time-rebate-001": makeRichCase({
      duration: "4 分钟",
      difficulty: 3,
      intelTitle: "群聊与账号情况",
      intelBadge: "兼职诈骗",
      actorName: "陈经理",
      actorRole: "兼职群派单员",
      expInitMeter: 36,
      intelFields: [
        { id: "channel", label: "来源", value: "陌生兼职群（非学校勤工中心）", tone: "warn" },
        { id: "claimed", label: "对方说法", value: "电商销量推广兼职", tone: "neutral" },
        { id: "cluePay", label: "收款账户", value: "待核对（对方让转进谁的卡）", tone: "muted", lockedUntilClue: "f1" },
        { id: "clueLink", label: "下载软件", value: "待核对（浏览器下载的无备案安装包）", tone: "muted", lockedUntilClue: "f2" },
        { id: "clueLaw", label: "官方口径", value: "待核对（96110及保卫处反诈提示）", tone: "muted", lockedUntilClue: "f3" }
      ],
      expAct1: {
        lines: [
          { speaker: "派单员陈经理", text: "同学你好！新人第一单给合作店铺点个收藏截屏发我，直接转你 18.8 红包，一分钱不用垫。", kind: "other" },
          { speaker: "群友", text: "刚做了两单提现 85 到支付宝了，比在校园发传单轻松多了。[截图]", kind: "other" },
          { speaker: "个人想法", text: "正好这月生活费见底，群里五六个人接连晒了收款图，只点个收藏应该吃不了亏。", kind: "system" },
          { speaker: "下铺室友", text: "咦你也加了这个校园兼职群？我看群主刚才又新放了十个点赞名额。", kind: "other" }
        ],
        prompt: "面对“点关注就领 18.8 元、不垫钱”的群消息，你打算怎么做？",
        choices: [
          { id: "f1_quit", text: "觉得路子太怪没点收藏，但发现舍友也在看这群，准备查清套路提醒他", tag: "停手并查套路", riskDelta: -14, isOptimal: true, feedback: "你自己没领那十几块钱，转头发现下铺舍友正准备下对方的专用 App。", next: "act2_clue" },
          { id: "f1_try", text: "先顺手点个收藏领那 18.8 元红包，只要开始要我转钱我就立马删群", tag: "先拿小甜头", riskDelta: 18, feedback: "还真秒到账了 18.8 元。对方紧接着拉你进小群发来 500 元垫付任务，做完返 650。", next: "act1_relaxed" },
          { id: "f1_ask", text: "私聊问他有没有公司营业执照和正规兼职结算截图", tag: "追问对方资质", riskDelta: 8, feedback: "对方发来一张模糊不清的营业执照照片，催你“名额只剩 2 个，要接高佣单先下这个软件”。", next: "act2_clue" }
        ],
        relaxedBranch: {
          lines: [
            { speaker: "手机提醒", text: "微信收款到账 18.80 元。紧接着陈经理发来一个链接，让你下载蓝色图标的“极速任务”接 500 元垫付单。", kind: "alert" }
          ],
          prompt: "刚拿了 18.8 元，对方抛来“垫 500 赚 150”的限时大单，怎么办？",
          choices: [
            { id: "f1r_pause", text: "十来分钟白赚 150 太离谱了，先别转钱，看看他这软件和收款人", tag: "临付停手核对", riskDelta: -6, isOptimal: true, feedback: "在打开转账密码界面前停住了，先把软件和账号底细摸清楚。", next: "act2_clue" },
            { id: "f1r_pay500", text: "前面真给了 18.8，咬牙拿生活费先转 500 试水一次看看真假", tag: "转 500 试水", riskDelta: 24, feedback: "500 真返了 650，对方紧接着给你派了 3000 元“三连单”，做不完前面本金一起卡住。", next: "act2_clue" },
            { id: "f1r_friend", text: "把任务截图转发给隔壁寝室做过兼职的同学帮忙看一眼", tag: "发给同学参谋", riskDelta: -2, feedback: "同学回你一句“千万别转，看清他的账号和链接再说”。", next: "act2_clue" }
          ]
        }
      },
      expAct2Clues: {
        title: "查清这套兼职的几个破绽",
        prompt: "点击核查下面的关键细节，至少查清 2 处后再继续：",
        lines: [{ speaker: "现场情况", text: "把群里的链接、收款截图和官方渠道放在一起比对一下，马上能看出端倪。", kind: "system" }],
        clues: [
          { id: "f1", icon: "01", title: "转账收款人名字", summary: "看群友晒的转账对方户名", verifyDetail: "每一笔都转给毫不相干的陌生个人银行卡，甚至每次名字都换，根本不是商家对公结算。", riskDelta: -10, intelKey: "cluePay", intelValue: "全是随机个人账号在收钱" },
          { id: "f2", icon: "02", title: "专用软件安装提示", summary: "看链接弹出的安装页面", verifyDetail: "只能绕过应用商店从浏览器下载，手机系统直接弹风险提醒，没有任何备案信息。", riskDelta: -10, intelKey: "clueLink", intelValue: "高风险未备案安装包" },
          { id: "f3", icon: "03", title: "96110 对垫付单的说明", summary: "对照校园保卫处和反诈提醒", verifyDetail: "所有先给小红包、再引你下载软件垫钱做“联单”的，没有一个例外，都是刷单诈骗。", riskDelta: -8, intelKey: "clueLaw", intelValue: "确认属于典型刷单诈骗" }
        ]
      },
      expAct2: {
        timeoutChoiceIndex: 1,
        lines: [
          { speaker: "派单员陈经理", text: "同学快点哦，3000 元三连单刚有人抢完第二单就全额返了，你要是不跟上刚才那 500 的名额就要作废了，再不行借花呗周转十分钟就回来！", kind: "other" },
          { speaker: "手机界面", text: "微信群消息一条接一条弹窗催促，室友还在问你到底跟不跟。", kind: "system" }
        ],
        prompt: "对方步步催着转大额垫付款（哪怕怂恿借网贷），你下一步怎么处理？",
        choices: [
          { id: "f2_block", text: "彻底收手不转一分钱，保留聊天和网址截屏退群并提醒同群同学", tag: "截屏留证退群", riskDelta: -18, isOptimal: true, feedback: "果断收手，顺带把截图发给同寝同学提了醒，没人往里继续填钱。", next: "act3_final" },
          { id: "f2_mute", text: "自己把派单员拉黑退群完事，不好意思跟刚问你的同学多提这事", tag: "自己退群不声张", riskDelta: 10, feedback: "你自己没亏钱，不过刚才跃跃欲试的室友晚上还在群里问别人能不能接。", next: "act3_final" },
          { id: "f2_pay_more", text: "想着只要把最后这笔任务走完就能连本带利全退回来，凑钱转进去", tag: "继续加钱硬补", riskDelta: 32, feedback: "刚转完对方马上发来“操作超时系统卡单”，接着账号就被拉黑，几千元生活费直接打水漂！", next: "danger_incident" }
        ]
      },
      expAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "群消息动态", text: "你准备彻底收尾时，发现下铺同学刚才没忍住往里面垫了 1500，正急着转下一笔“解冻费”。", kind: "alert" }],
        prompt: "碰到身边同学已经陷了一步进去，最后这一步你怎么收尾？",
        choices: [
          { id: "f3_report", text: "拉住他别再补钱，帮着保存全部收款账号、网址截图，一起打 96110 并联系学校保卫处报案", tag: "停付留证并报案", riskDelta: -18, isOptimal: true, feedback: "虽然没抢回前面全部零花钱，但及时保住了他差点转出去的 5000 元学费，警方也登记了涉案账号。", next: "safe_perfect" },
          { id: "f3_delete", text: "叫他赶紧把软件删了、聊天记录清空，千万别转钱了，就当买个教训不报警", tag: "删软件没留证", riskDelta: 10, feedback: "后续没继续被骗，但删干净记录错过了第一时间冻结涉案账号的机会。", next: "warning_delayed" },
          { id: "f3_hack", text: "听说贴吧有“网安高手”能黑进平台拿回本金，帮他交个几百服务费试试", tag: "轻信网上追款", riskDelta: 28, feedback: "所谓网上“黑客追款”全是第二轮骗子，收完定金直接拉黑失联。", next: "danger_incident" }
        ]
      },
      expEndings: {
        safe_perfect: {
          grade: "S", outcome: "safe", badge: "止损干脆", title: "识破小额诱饵，自己脱身还拉住了同学",
          summary: "你看清了陌生人收款与无备案软件的破绽，没往里投钱，并保住证据协助 96110 和保卫处追查。",
          review: "刷单骗局前面十块几十块真给，只是筛选谁愿意把戒心放下来；真动手宰客永远在“三连单”和“卡单解冻”。",
          advice: ["兼职优先找学校勤工助学中心或正规持牌招聘平台", "所有要求私下下载软件、给个人账号垫钱的全直接删掉", "万一转了钱，保留截图流水立刻打 110 或 96110"],
          keyActions: ["不垫一分钱", "不装来历不明软件", "留好截屏流水", "及时找 96110"]
        },
        warning_delayed: {
          grade: "B", outcome: "warning", badge: "惊险抽身", title: "勉强没栽大跟头，但中间吃过亏或漏了报案",
          summary: "最后守住了大额资金，不过前面试探领甜头/犹豫吃亏，或者删掉记录没去报警登记。",
          review: "受骗后千万别觉得丢人就删记录，骗子正好指望受害者不敢报警继续行骗。",
          advice: ["转账哪怕失败也不要删聊天记录和转账回单", "提醒宿舍同学警惕同群来源的兼职广告"],
          keyActions: ["不试水小甜头", "保留完整记录", "及时提醒同伴"]
        },
        danger_incident: {
          grade: "C", outcome: "danger", badge: "连续被骗", title: "抱着回本心态一路补款，连“二次追款”也中招",
          summary: "先被“联单返现”和“解冻金”套走生活费，最后又信了网上的虚假追款广告再次受损。",
          review: "人在已经亏了一千块的时候最容易急红眼，骗子就是捏准了“不想认赔”的心理一步步把人拖下水。",
          advice: ["第一笔垫付就要意识到“不可能连本带利返”，马上停手认赔止损", "追回资金只能靠公安机关，网上声称能黑客追款的百分百是骗子"],
          keyActions: ["及时认赔停手", "绝不网贷凑解冻费", "拒绝网上所谓追款"]
        }
      },
      helperIntelFields: [
        { id: "mood", label: "室友状态", value: "刚转走 3000，被恐吓要再转 5000 才能提现", tone: "danger" },
        { id: "risk", label: "最急的事", value: "手机输密码界面已经打开，随时按指纹确认", tone: "danger" },
        { id: "verify", label: "查证情况", value: "待带他核对收款人和 96110", tone: "muted", lockedUntilClue: "fh1" },
        { id: "support", label: "求助电话", value: "96110 / 保卫处(23508962·津南85358962)", tone: "safe" }
      ],
      helperAct1: {
        lines: [
          { speaker: "室友小苏", text: "你别拉我！对面说再不把 5000 解冻费转过去，刚才那 3000 本金系统直接作废，还要发通知给学校辅导员！", kind: "other" },
          { speaker: "手机屏幕", text: "小苏手都在抖，支付页面已经输到四位密码了。", kind: "system" },
          { speaker: "室友小苏", text: "我就差按最后一下指纹就能把三千拿回来了，求你别拦着我！", kind: "other" }
        ],
        prompt: "室友急着要按支付密码“捞回 3000 本金”，你当面怎么劝最能拦住他？",
        choices: [
          { id: "fh1_calm", text: "“先停五秒别按！我陪你想办法找回这三千，但这一笔要是也出去真成八千了！”", tag: "先稳住手别按", riskDelta: 24, isOptimal: true, feedback: "听到你要陪他一起想办法找回那三千，小苏动作停了一瞬，抬头喘了口气。", next: "act2_clue" },
          { id: "fh1_scold", text: "“怎么这么蠢！全班天天放反诈宣传你聋了吗，快把手机放下来！”", tag: "大声责骂", riskDelta: -24, feedback: "小苏脸一下涨红：“我的钱我自己担着，不用你在这马后炮！”差点当场背过身点确认。", next: "act2_clue" },
          { id: "fh1_wait", text: "“哎呀那要不先凑凑看，说不定把这笔走完人家真把钱退回来了？”", tag: "随声附和", riskDelta: -28, feedback: "这句话彻底卸掉了小苏最后的防备，手指刚要落下去就被另一位室友慌忙拦住。", next: "act2_clue" }
        ]
      },
      helperAct2Clues: {
        title: "陪着慌神的室友当场看这三样",
        prompt: "人在着急时讲大道理听不进去，陪他看眼前的实证（至少确认 2 处）：",
        lines: [{ speaker: "现场情况", text: "你拉着小苏把手机放在桌上，逐项打开核对。", kind: "system" }],
        clues: [
          { id: "fh1", icon: "01", title: "比对前两笔收款人名字", summary: "翻出转账记录看户名和卡号", verifyDetail: "两次转账收款人名字完全不同，都是陌生私人卡，根本不是公司账户。", riskDelta: 12, intelKey: "verify", intelValue: "看清收款方全是个人散户" },
          { id: "fh2", icon: "02", title: "在反诈 App 查对方链接", summary: "把对方发来的域名贴进去查一下", verifyDetail: "系统直接弹出红色风险拦截提示，明确标注涉诈网址。", riskDelta: 12, intelKey: "risk", intelValue: "反诈平台已标红涉诈网址" },
          { id: "fh3", icon: "03", title: "免提打 96110 听民警一句", summary: "直接让官方接线员当面确认", verifyDetail: "民警一句话点醒他：“解冻金百分之百是骗局，马上停手留截图报案！”", riskDelta: 10, intelKey: "mood", intelValue: "总算清醒下来放弃转账" }
        ]
      },
      helperAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "室友小苏", text: "天……真要是转出去八千块我这学期生活费就没了。但我觉得好丢人，不想去报警行吗？", kind: "other" }],
        prompt: "5000 元总算没转出去，对前面已经损失的那 3000 元怎么帮他收尾？",
        choices: [
          { id: "fh3_accompany", text: "安抚他别背心理包袱，帮着把聊天和流水全截屏，陪去保卫处和派出所报案", tag: "陪着留证报案", riskDelta: 20, isOptimal: true, feedback: "有你陪着做笔录，小苏冷静了很多，银行和警方当天就对涉案卡走了紧急止付登记。", next: "helper_perfect" },
          { id: "fh3_skip_police", text: "安慰他保住五千就算万幸了，嫌去派出所折腾的话把软件卸掉算了", tag: "嫌麻烦不报警", riskDelta: -8, feedback: "保住了 5000，不过错过了黄金半小时的止付窗口，而且骗子还在群里拉别人。", next: "helper_partial" },
          { id: "fh3_leave", text: "觉得他已经听劝了，收拾东西先回图书馆自习让他自己缓一缓", tag: "半路先离开", riskDelta: -25, feedback: "你刚走十分钟，对方又发来“不打款就联系辅导员”的假公文图片，小苏差点又转了 2000。", next: "helper_failed" }
        ]
      },
      helperEndings: {
        helper_perfect: { grade: "S", outcome: "safe", badge: "拉人一把", title: "拦住 5000 元大损失，陪他体面走完报案", summary: "你没在紧张时嘲笑室友，而是用收款记录和 96110 帮他彻底清醒，还一路陪去取证报警。", review: "当事人被骗后最难受的不是亏钱，而是怕被同学笑话。不嘲讽、陪着去报案是最实在的帮助。", advice: ["第一时间劝对方停在输入密码前，绝对别羞辱对方", "借助 96110 等第三方声音比朋友干劝更有说服力", "帮忙保存流水和安装包，陪他打通报警这关"], keyActions: ["稳住不责备", "对比收款卡号", "打 96110 核实", "陪着留证报案"] },
        helper_partial: { grade: "B", outcome: "warning", badge: "帮了一半", title: "眼前的钱拦住了，报警取证没能跟到底", summary: "拦住了后续大额打款，但之前说话太冲差点谈崩，或因为怕麻烦没陪他去保存证据报案。", review: "越早报案越有机会走银行紧急止付，别让羞耻心替骗子兜底。", advice: ["千万别因为觉得金额不大或丢面子就放弃报案", "先截屏保记录，绝对不要一气之下删光 App"], keyActions: ["及时报警止付", "不删聊天流水"] },
        helper_failed: { grade: "C", outcome: "danger", badge: "没拦彻底", title: "刺激了逆反心理或过早走开，险情又起", summary: "当面讥讽把室友推回防御状态，或者刚稳住就先走开，让骗子后续威胁钻了空子。", review: "骗子在发现目标想退缩时一定会发假通缉令、假通知来吓人，有人陪着才扛得住。", advice: ["绝不在同伴惊慌时骂他蠢", "确认对方卸掉恶意软件、拉黑联系人并联系家长/辅导员前先别走开"], keyActions: ["不能当面责骂", "防住二次恐吓"] }
      },
      observerIntelFields: [
        { id: "source", label: "资料来源", value: "校保卫处与派出所反诈通报", tone: "neutral" },
        { id: "type", label: "涉及场景", value: "反诈骗 · 兼职刷单", tone: "danger" },
        { id: "goal", label: "复盘重点", value: "梳理诱导顺序与报案要留的材料", tone: "safe" }
      ],
      observerStage1: {
        title: "第一步 · 挑出骗局里的关键套路",
        instruction: "翻看事件回放，标出真正把学生一步步拖进坑里的 3 处危险节点：",
        logs: [
          { id: "ol1", time: "Day1 14:00", speaker: "兼职群聊", text: "“新人关注点赞日入过百，第一单免垫付直接发 18.8 红包。”", isRedFlag: true, reason: "用零成本小红包先筛出放松警惕的人，让人误以为这群真能赚钱。" },
          { id: "ol2", time: "Day1 14:20", speaker: "群友聊天", text: "群里几个人聊起昨晚食堂新窗口不好吃，顺带刷了两张收款图。", isRedFlag: false, reason: "群里日常闲聊加托儿氛围烘托，关键机关仍在任务转入垫付那一步。" },
          { id: "ol3", time: "Day1 15:10", speaker: "派单员私聊", text: "“下载专用软件做 3000 元三连单，必须连续完成三单系统才统一返现。”", isRedFlag: true, reason: "脱离正规平台并用“三连单”捆绑，投入越大越不敢中途认赔退出。" },
          { id: "ol4", time: "Day1 15:40", speaker: "当事人自述", text: "“我平时周末也会去学校图书馆做勤工助学值班。”", isRedFlag: false, reason: "正常校内兼职经历，和本案风险没有关系。" },
          { id: "ol5", time: "Day1 16:05", speaker: "客服弹窗", text: "“操作超时系统卡单！必须补交 5000 元解冻金，否则联系学校并起诉。”", isRedFlag: true, reason: "借“卡单解冻”加威胁心理，专门针对想拿回本金的人反复收割。" }
        ]
      },
      observerStage2: {
        title: "第二步 · 哪一步停手损失最小",
        instruction: "整个过程里，哪一个转折点最适合彻底退出？",
        nodes: [
          { id: "on1", label: "看到对方发外部安装包、开始要求自己掏钱垫付时立刻退群", desc: "还没往里面转出大额本金，零损失全身而退。", isBest: true, feedback: "对的。只要一出现“下载未知软件”和“先垫钱再返”，无论前面给了多少钱，立刻退出绝不会错。" },
          { id: "on2", label: "转完 3000 元遇到卡单被要求交 5000 解冻费时停下来", desc: "保住了后面更大的损失，但前面 3000 元已经转进对方私人卡里。", isBest: false, feedback: "属于亡羊补牢的止损点，比继续投 5000 强得多，但仍吃了亏。" },
          { id: "on3", label: "凑完网贷交了两轮解冻金发现被拉黑才报警", desc: "资金已被多层拆转，追回难度很大。", isBest: false, feedback: "拖到这一步代价过重。" }
        ]
      },
      observerStage3: {
        title: "第三步 · 报案时必须留好哪 4 样证据",
        instruction: "万一已经发生转账，去派出所或保卫处报警前，以下哪 4 项不能丢？",
        options: [
          { id: "or1", text: "完整的转账电子回单与对方收款卡号户名", required: true, feedback: "银行查流向和第一时间止付冻结全靠这个。" },
          { id: "or2", text: "和派单员、客服聊天的完整截图（带账号信息）", required: true, feedback: "能证明诈骗话术、诱导过程与涉案社交账号。" },
          { id: "or3", text: "对方发过来的软件安装包或原始邀请链接", required: true, feedback: "方便网警溯源网站域名并阻断别人继续受骗。" },
          { id: "or4", text: "按时间写清转了几笔、总共亏了多少钱的清单", required: true, feedback: "民警立案和核对金额时可以一眼看清。" },
          { id: "or5", text: "顺手先用新号假装还要做单套骗子话，看能不能套出退钱", required: false, feedback: "个人跟骗子周旋很难套出真身份，反而拖延警方止付黄金时间。" },
          { id: "or6", text: "卸载涉诈软件、把聊天框也顺手清了眼不见为净", required: false, feedback: "等于把证据全毁了，后面根本没法核实对方的资金链和账号。" }
        ]
      },
      observerEndings: {
        observer_excellent: { grade: "S", outcome: "safe", badge: "复盘到位", title: "把“小红包—联单—卡单”一整套路看穿了", summary: "你看清了小额诱饵和三连单捆绑的门道，清楚垫付前就该退场，也牢记不删软件先保证据去报警。", review: "刷单骗局的套路十几年如一日，变的是由头（点赞、影视、抢票），不变的是“先垫钱才返”。", advice: ["凡是要垫资和装陌生软件的兼职直接删掉", "保留全部凭证及时报警，不跟骗子多费口舌"], keyActions: ["垫钱前退群", "保存转账流水", "直接找 96110"] },
        observer_good: { grade: "A", outcome: "safe", badge: "完成复盘", title: "掌握了兼职刷单的基本辨别方法", summary: "已经明白“拿完小利千万别垫大钱”，记住出事后留好聊天与流水再报警。", review: "遇到不确定的兼职，随手去反诈平台一查或者问下校内老师最省心。", advice: ["正规兼职不会让你自己往里面先转钱"], keyActions: ["不垫资", "留证据", "及时止损"] }
      }
    }),

    "cyber-phishing-password-001": makeRichCase({
      duration: "3 分钟",
      difficulty: 2,
      intelTitle: "邮件和网页细节",
      intelBadge: "网络钓鱼",
      actorName: "发件显示：信息中心",
      actorRole: "可疑通知邮件",
      expInitMeter: 35,
      intelFields: [
        { id: "subject", label: "邮件主题", value: "【紧急】统一认证将于两小时后冻结", tone: "warn" },
        { id: "sender", label: "发件邮箱", value: "待核对（点开看完整后缀）", tone: "muted", lockedUntilClue: "cy1" },
        { id: "domain", label: "网址域名", value: "待核对（看浏览器地址栏）", tone: "muted", lockedUntilClue: "cy2" },
        { id: "form", label: "要填的内容", value: "待核对（密码外还额外要什么）", tone: "muted", lockedUntilClue: "cy3" },
        { id: "official", label: "官方入口", value: "官网书签(.nankai.edu.cn) / 网信办 / 保卫处23508962", tone: "safe" }
      ],
      expAct1: {
        lines: [
          { speaker: "收件箱邮件", text: "【紧急】南开统一身份认证系统升级，您的账号两小时后即将停用，影响选课与成绩查询，请立即点击下方蓝色按钮完成核验。", kind: "other" },
          { speaker: "宿舍现场", text: "今天正好是选课系统开放第一天，你用手机瞄了一眼，发现点开后的网页配色、校徽还真跟平时长一个样。", kind: "system" },
          { speaker: "对桌同学", text: "我也刚收到这封邮件！是不是得赶紧验一下，万一两点钟把咱选课通道锁了呢？", kind: "other" }
        ],
        prompt: "赶上今天要选课，看到“两小时停用”的邮件，你第一步怎么做？",
        choices: [
          { id: "cy1_close", text: "不点邮件里的按钮，另开页面从收藏夹里的学校官网进去看一眼", tag: "自己从官网进", riskDelta: -12, isOptimal: true, feedback: "从自己平时存的书签进系统完全没异常，但班群里正好也有人转发这封邮件问是不是真的。", next: "act2_clue" },
          { id: "cy1_peek", text: "半信半疑，点开邮件里的链接先看看界面，心里想着不输密码就行", tag: "点开链接看看", riskDelta: 12, feedback: "里面果然是个带校徽的登录页，页面上方还有个“11 分钟后失效”的红色倒数计时。", next: "act2_clue" },
          { id: "cy1_fill", text: "怕耽误下午抢课，顺手敲上了学号和统一认证密码准备点登录", tag: "顺手输入密码", riskDelta: 24, feedback: "刚填完密码点下一步，页面忽然跳出一个新框让你补填银行卡号和手机短信验证码，你一下愣住了。", next: "act1_relaxed" }
        ],
        relaxedBranch: {
          lines: [
            { speaker: "网页弹窗", text: "为核实本人使用，请补充绑定常用的银行卡号与刚刚收到的 6 位短信验证码。", kind: "alert" }
          ],
          prompt: "学校登录从来不要银行卡和短信验证码，发觉不对劲了，立刻怎么补救？",
          choices: [
            { id: "cyr_stop", text: "先别点最后提交，马上查一眼发件箱后缀和上方网址", tag: "停在提交前查", riskDelta: -8, isOptimal: true, feedback: "好在没点最后确认，先把网页域名和发件邮箱彻底看清。", next: "act2_clue" },
            { id: "cyr_ignore", text: "会不会是学校新加的防盗号功能？再刷新一下看看提示", tag: "犹豫再刷新", riskDelta: 10, feedback: "刷新后红色倒数变成了两分钟，催得更急了，赶紧看下网页细节吧。", next: "act2_clue" },
            { id: "cyr_submit", text: "心想官方通知应该跑不了，把刚收到的验证码直接填完点提交", tag: "照填验证码", riskDelta: 30, feedback: "刚点完提交，页面就卡在“系统维护中”，两分钟后手机收到一连串异地登录短信。", next: "act2_clue" }
          ]
        }
      },
      expAct2Clues: {
        title: "核对这封邮件和网页的破绽",
        prompt: "至少核查 2 处细节再处理（查全 3 处能掌握完整线索）：",
        lines: [{ speaker: "检查现场", text: "钓鱼网页壳子做得再逼真，只要把邮箱和域名展开，破绽一般藏不住。", kind: "system" }],
        clues: [
          { id: "cy1", icon: "01", title: "点开发件人真实邮箱", summary: "别只看“信息中心”四个大字", verifyDetail: "显示名称写着信息中心，展开里面的邮箱地址却是一串乱七八糟的陌生境外后缀。", riskDelta: -10, intelKey: "sender", intelValue: "显示名假冒，发件后缀是外部野邮" },
          { id: "cy2", icon: "02", title: "核对浏览器地址栏域名", summary: "逐字母看当前网页主域名", verifyDetail: "正规域名是 `.nankai.edu.cn`，而这个页面是 `nankai-verify-auth.xyz` 拼出来的山寨地址。", riskDelta: -12, intelKey: "domain", intelValue: "非 .edu.cn 官方山寨域名" },
          { id: "cy3", icon: "03", title: "看页面多要了什么字段", summary: "对比平时登录校内门户的步骤", verifyDetail: "学校登录只需要账号密码或校内统一认证，额外管你要银行卡号和短信码明显是奔着盗号盗刷去的。", riskDelta: -8, intelKey: "form", intelValue: "超范围套取验证码和银行卡" }
        ]
      },
      expAct2: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "班级群聊", text: "有同学刚在群里艾特全体：“这封停用邮件看着挺像真的，我正准备填呢，大家都收到了吗？”", kind: "system" }],
        prompt: "确认这是钓鱼网址了，而且班群里已有同学差点中招，你接着怎么做？",
        choices: [
          { id: "cy2_report", text: "打上“假邮件别填”字样截屏发群提醒大家，并转发原件信息报给网信办", tag: "打码预警并上报", riskDelta: -18, isOptimal: true, feedback: "群里两三个正填到一半的同学立刻关了网页，网信办当天就把这个山寨域名拉黑拦截。", next: "act3_final" },
          { id: "cy2_close_only", text: "自己把邮件直接彻底删了关掉浏览器，想着别人肯定也不会信吧", tag: "只管自己删掉", riskDelta: 6, feedback: "你自己是躲开了，下课回寝室发现对床同学还在纠结要不要重新输一遍。", next: "act3_final" },
          { id: "cy2_forward", text: "随手把网页链接原样扔进班群，问一句“有人知道这链接真假吗”", tag: "直接转原链接问", riskDelta: 20, feedback: "群里两个迷迷糊糊刚睡醒的同学没看文字，顺手点进链接就把密码输进去了。", next: "act3_final" }
        ]
      },
      expAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "同学私聊", text: "完蛋，刚才手太快了，我好像把学号、平时常用的密码还有验证码全填完提交了，现在怎么办？", kind: "other" }],
        prompt: "要是自己或身边同学已经手滑把密码填进去了，最后这步最关键做什么？",
        choices: [
          { id: "cy3_reset", text: "立刻从官网入口把统一认证和同密码平台全改掉，踢出未知登录并联系网信办", tag: "马上从官网改密", riskDelta: -18, isOptimal: true, feedback: "改掉密码清除了登录态，黑客手里那套旧凭据立刻作废，校园邮箱也没被盗用。", next: "safe_perfect" },
          { id: "cy3_wait", text: "先观望两天看看有没有异常登录短信，等真出事了再说", tag: "等等看动静", riskDelta: 20, feedback: "钓鱼后台拿到密码通常几分钟内就自动群发垃圾邮件，等两天号早被人拿去坑同班同学了。", next: "warning_delayed" },
          { id: "cy3_same_pwd", text: "在原密码末尾顺手加个感叹号改一下，觉得应该就猜不着了", tag: "微调原密码应付", riskDelta: 32, feedback: "密码只改末尾一位很容易被撞库猜出，当天晚上邮箱就被盗发了一堆借钱和钓鱼消息。", next: "danger_incident" }
        ]
      },
      expEndings: {
        safe_perfect: { grade: "S", outcome: "safe", badge: "看清套路", title: "认出山寨域名，顺带救了全班的账号", summary: "没从邮件跳过去的链接输密码，查清了邮箱后缀与山寨域名，还帮误填的同学抢在被盗前从官网改了强密码。", review: "钓鱼邮件最爱挑抢课、发奖学金、改密码的节骨眼下手，核对真假只看地址栏主域名就够了，别看校徽像不像。", advice: ["登录校园网永远走自己收藏夹里的 `.nankai.edu.cn` 官方入口", "发现钓鱼邮件直接带图预警，不要把能点击的危险网址直接转进群", "如果不小心填过了，一分钟内改掉统一认证密码和用同一密码的其他网站"], keyActions: ["走官方书签登录", "核对主域名后缀", "打码再群内提醒", "误填即刻换新密码"] },
        warning_delayed: { grade: "B", outcome: "warning", badge: "反应偏慢", title: "保住了大部分东西，但应急留有空档", summary: "自己躲开了盗号，但因为前面点填过、没提醒群友，或者改密不够快，留了些被动风险。", review: "账号密码一旦泄出去拼的就是手速，等对方登上去再处理就只能到处辟谣了。", advice: ["怀疑泄密后先改密码再查原因", "不要在不同网站图省事用同一套密码"], keyActions: ["不点邮件链接", "及时改强密码", "报网信办封堵"] },
        danger_incident: { grade: "C", outcome: "danger", badge: "账号外泄", title: "统一认证被盗，波及同系同学", summary: "在山寨页面交出了密码和验证码且没及时换成独立强密码，黑客拿走权限继续给通讯录联系人发钓鱼链接。", review: "在高校里一个同学邮箱失守，常常连累半个课题组接着中招。", advice: ["任何校内邮件要求点链接输密码+银行卡的，百分之百是假的", "已经提交后立刻致电网信办服务台冻结重置"], keyActions: ["换独立强密码", "联系网信办", "通知联系人别点链接"] }
      },
      helperIntelFields: [
        { id: "mood", label: "同学状况", value: "正对着山寨网页敲学号，马上点发送验证码", tone: "warn" },
        { id: "risk", label: "容易踩坑处", value: "觉得校徽和页面配色一模一样，应该假不了", tone: "warn" },
        { id: "verify", label: "一起核对", value: "待帮他指认域名和发件后缀", tone: "muted", lockedUntilClue: "cyh1" },
        { id: "support", label: "处理部门", value: "学校网信办 / 官网主页通知", tone: "safe" }
      ],
      helperAct1: {
        lines: [{ speaker: "同学小周", text: "快帮我看看！选课前说两小时冻结统一认证，你看这网页跟学校一模一样，我把验证码填了就能保住账号了吧？", kind: "other" }],
        prompt: "同学手指就悬在“获取验证码”那儿，你开口第一句怎么拉住他？",
        choices: [
          { id: "cyh1_stop", text: "“等下先别点！网址是不是 .edu.cn，你念给我听一下？”", tag: "喊停先念域名", riskDelta: 24, isOptimal: true, feedback: "小周一下停住，顺手点开顶部地址栏指给你看。", next: "act2_clue" },
          { id: "cyh1_guess", text: "“看起来还挺像真的啊，要不你先随便输个假学号试一试看能不能过？”", tag: "试着填着玩", riskDelta: -22, feedback: "去钓鱼站试着填东西同样可能触发异常跳转或误填真号，你马上反应过来得先查网址。", next: "act2_clue" },
          { id: "cyh1_scold", text: "“天天发防诈邮件白发了？这种一眼假的页面你也敢填啊！”", tag: "先吐槽两句", riskDelta: -24, feedback: "小周面子有点挂不住：“急着选课一时没注意嘛！”好在手停下来了。", next: "act2_clue" }
        ]
      },
      helperAct2Clues: {
        title: "带着同学自己看清三处破绽",
        prompt: "授人以渔，让同学亲眼看明白为啥这页是假的（至少查 2 项）：",
        lines: [{ speaker: "现场情况", text: "你凑到小周电脑屏幕前，指着上面几个不起眼的位置让他自己看。", kind: "system" }],
        clues: [
          { id: "cyh1", icon: "01", title: "指给他看地址栏主域名", summary: "对比 `.xyz` 和 `.edu.cn`", verifyDetail: "浏览器上面挂着 `.xyz` 域名，跟学校官网一点关系没有。", riskDelta: 12, intelKey: "verify", intelValue: "亲眼认出非学校官网域名" },
          { id: "cyh2", icon: "02", title: "展开收件箱发件人原地址", summary: "点开昵称后面的尖括号邮箱", verifyDetail: "昵称虽写“信息中心”，真实地址是一串乱码般的外部个人邮箱。", riskDelta: 10, intelKey: "risk", intelValue: "确认发件人昵称伪造" },
          { id: "cyh3", icon: "03", title: "从书签进学校主页对照", summary: "自己手动打开官网公告栏", verifyDetail: "学校官网不仅没任何冻结通知，还刚刚发了防范钓鱼邮件的公告。", riskDelta: 10, intelKey: "mood", intelValue: "彻底信服并收起页面" }
        ]
      },
      helperAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "同学小周", text: "好悬，差五秒钟真把我号给送上去了！咱班群刚才也有人发截图问呢，咱怎么提醒大伙？", kind: "other" }],
        prompt: "帮小周稳住账号后，怎么一起提醒宿舍或班里其他同学？",
        choices: [
          { id: "cyh3_all", text: "别转原链接，直接截图圈出假域名发班群提醒“走官网进”，顺手报给网信办", tag: "圈出假域名报网信办", riskDelta: 20, isOptimal: true, feedback: "群里几个人看到圈出来的假网址都后怕不已，网信办也马上跟进做了域封堵。", next: "helper_perfect" },
          { id: "cyh3_only", text: "把页面叉掉删了邮件就完事，“大家应该都看得出吧，不发群里打扰了”", tag: "删完没提醒大家", riskDelta: -6, feedback: "小周账号保住了，没过二十分钟同班另一位粗心的同学顺手在链接里填了资料。", next: "helper_partial" },
          { id: "cyh3_link", text: "让他把这封可疑邮件原封不动转到班群里，“大伙自己点开看一眼长啥样”", tag: "群里直接转原邮件", riskDelta: -30, feedback: "直接转发没打提醒的危险邮件，导致好几名不知情的同学顺手点了进去。", next: "helper_failed" }
        ]
      },
      helperEndings: {
        helper_perfect: { grade: "S", outcome: "safe", badge: "帮到位了", title: "不光拦住同学，还给班群打了预防针", summary: "你教同学认主域名和真实发件后缀，没把能点的假网址往群里发，而是截图圈出破绽提醒大伙并上报网信办。", review: "帮人防钓鱼，教会他自己瞄一眼域名比替他关十次网页更有用。", advice: ["群里发预警一定要打上字样、别发能直接点击的网址", "顺手转给网信部门能更快把山寨域名拦掉"], keyActions: ["教看真实域名", "不转可点击假链接", "圈图预警", "上报网信办"] },
        helper_partial: { grade: "B", outcome: "warning", badge: "帮了一半", title: "稳住身边一个人，忘记给群里和网信办提个醒", summary: "拦下了小周填表，但前面有点嘲笑语气或没往群里发防骗提醒，同波邮件还在害其他人。", review: "钓鱼邮件往往全校批量发，你收到的时候同专业大概率也都收到了。", advice: ["确认钓鱼后多一句班群截图提醒能拦下好几个人"], keyActions: ["及时提醒群友", "报学校网信办"] },
        helper_failed: { grade: "C", outcome: "danger", badge: "帮了倒忙", title: "冷嘲热讽或错把危险链接转发到群里", summary: "叫对方拿真假号去页面测试，或者直接把带链接的原邮件转进大群，让隐患传播更广。", review: "千万别抱“大家应该不会点”的念头转危险链接，永远有人扫一眼标题就手滑点开。", advice: ["永远不要把没屏蔽网址的钓鱼页面直接转到群里"], keyActions: ["禁转原网址", "别用真账号试探", "去官网核对"] }
      },
      observerIntelFields: [
        { id: "source", label: "资料来源", value: "网信办钓鱼邮件安全提示", tone: "neutral" },
        { id: "type", label: "涉及场景", value: "网络安全 · 账号仿冒", tone: "danger" },
        { id: "goal", label: "复盘重点", value: "挑出 3 处钓鱼特征与改密要点", tone: "safe" }
      ],
      observerStage1: {
        title: "第一步 · 挑出这封假邮件的破绽",
        instruction: "看下面的事件经过，点选出能拆穿这封钓鱼邮件的 3 个异常细节：",
        logs: [
          { id: "cl1", time: "09:00", speaker: "邮件头信息", text: "发件人显示为“信息中心”，点开看真实邮箱是一串境外免费邮箱后缀。", isRedFlag: true, reason: "显示名可以随便改，真正的发件邮箱后缀暴露它不是学校发的。" },
          { id: "cl2", time: "09:02", speaker: "邮件正文", text: "卡在选课高峰期发来“2小时未验证将停用全套教务权限”。", isRedFlag: true, reason: "专挑选课节点用“马上封号”吓人，让你一慌就来不及仔细查。" },
          { id: "cl3", time: "09:03", speaker: "宿舍环境", text: "学生正在电脑前刷新教务系统的课表安排。", isRedFlag: false, reason: "平时正常的选课前准备，不算危险细节。" },
          { id: "cl4", time: "09:04", speaker: "网页界面", text: "网页顶部配色与学校校徽排版看起来十分熟悉。", isRedFlag: false, reason: "网页切图和校徽几分钟就能抄过去，外观像不代表页面是真的。" },
          { id: "cl5", time: "09:05", speaker: "浏览器地址与表单", text: "网址域名挂在 `.xyz` 上，表单还多要了银行卡号和手机短信码。", isRedFlag: true, reason: "非 `.edu.cn` 官网后缀加上索要银行卡和短信验证码，直接坐实盗号骗局。" }
        ]
      },
      observerStage2: {
        title: "第二步 · 选出最稳妥的处理时机",
        instruction: "面对这种紧急认证通知，下面哪一步操作风险最低？",
        nodes: [
          { id: "cn1", label: "收到通知先不点邮件里的链接，自己从官网书签登进去查消息", desc: "哪怕假网页做得再像，压根没打开也不会丢任何信息。", isBest: true, feedback: "最省事也最稳妥，平时存好学校官网书签就是一道现成防火墙。" },
          { id: "cn2", label: "已经手滑输完密码提交，一分钟内从官网重设强密码并通知网信办", desc: "凭据虽然发了出去，抢在对方操作前换掉密码和会话通常还能挽救。", isBest: false, feedback: "这是亡羊补牢的黄金补救法，但多少已经冒过一次风险。" },
          { id: "cn3", label: "等室友说自己邮箱群发借钱信息了才急着改密码", desc: "不仅号丢了，身边同学可能早被连累中招。", isBest: false, feedback: "反应晚了，影响已经扩散出去。" }
        ]
      },
      observerStage3: {
        title: "第三步 · 遇到钓鱼邮件后要做哪 4 件事",
        instruction: "收到可疑认证邮件甚至误填过一次后，下面哪 4 个动作才是正路？",
        options: [
          { id: "cr1", text: "把发件地址、原始邮件和山寨域名截图送给网信办封堵", required: true, feedback: "网信办能直接把域名和发件源拉黑，保护还没看邮件的同学。" },
          { id: "cr2", text: "如果填过密码，立刻从官网更换强密码并换掉同密码其他账号", required: true, feedback: "避免骗子拿着同一套账号密码去撞库你的网盘或社交号。" },
          { id: "cr3", text: "去账号安全里查看最近登录设备，把陌生记录全部踢下线", required: true, feedback: "防止对方在改密前早就保留了长期登录状态。" },
          { id: "cr4", text: "截图打上警告发班群提醒“核对官网域名”，不转可点击原网址", required: true, feedback: "既提醒同学看清楚，又不至于让人手误又点进去。" },
          { id: "cr5", text: "点页面最下面那个“取消邮件订阅”顺便反馈自己不是本人", required: false, feedback: "钓鱼站的取消订阅按钮只是验证你账号活跃，甚至趁机骗更多信息。" },
          { id: "cr6", text: "提交后看提示密码错了，换平时另一个常用密码再试提交一次", required: false, feedback: "不少假网站专门故意报“密码错”，就为了骗你把常用的几个备用密码全试一遍。" }
        ]
      },
      observerEndings: {
        observer_excellent: { grade: "S", outcome: "safe", badge: "复盘到位", title: "抓住了识别域名与误填极速改密的关键", summary: "你看清了发件后缀伪装、焦虑催促和山寨域名三条关键点，也知道误填后要快换强密码并踢掉陌生登录。", review: "真假网站就看两个位置：真实发件邮箱和地址栏主域名，其他漂亮页面都能假造。", advice: ["重要校园和支付账号分开设置独立密码", "平时尽量从收藏夹进教务系统"], keyActions: ["看主域名不看Logo", "警惕倒计时催促", "误填即刻换强密"] },
        observer_good: { grade: "A", outcome: "safe", badge: "完成复盘", title: "掌握了校内钓鱼邮件的常规防范", summary: "记住不要直接点邮件里跳转过去输密码和验证码，收到可疑邮件多走官网验证一遍。", review: "多手点一次官网收藏夹，比事后到处辟谣改密省事百倍。", advice: ["遇账号冻结通知直接去学校官网找公告核实"], keyActions: ["走官网入口", "及时报网信办", "护好验证码"] }
      }
    }),

    "fire-lab-electrical-smoke-002": makeRichCase({
      duration: "3 分钟", difficulty: 3, intelTitle: "实验室现场情况", intelBadge: "实验室起火", actorName: "阿明", actorRole: "同组实验搭档", expInitMeter: 40,
      intelFields: [
        { id: "location", label: "冒烟位置", value: "实验台右侧插排（挨着试剂架）", tone: "danger" },
        { id: "reagent", label: "附近试剂", value: "待查看（确认旁边瓶子装什么）", tone: "muted", lockedUntilClue: "lc1" },
        { id: "power", label: "电源开关", value: "待查看（门口配电箱断电条件）", tone: "muted", lockedUntilClue: "lc2" },
        { id: "ext", label: "扑救方法", value: "待查看（电火和有机试剂禁忌）", tone: "muted", lockedUntilClue: "lc3" },
        { id: "contact", label: "应急电话", value: "课题组安全员 / 保卫处(23508962·85358962) / 119", tone: "safe" }
      ],
      expAct1: {
        lines: [
          { speaker: "实验室现场", text: "晚上九点半实验快收尾时，仪器后面那排插座忽然吱吱响了几声，紧接着冒出一股刺鼻的白烟。", kind: "alert" },
          { speaker: "同组阿明", text: "别急着拉闸！我这组测试数据还有四十秒才导出完，等保存进 U 盘再拔线行不？", kind: "other" },
          { speaker: "同组小刘", text: "烟好像越来越黑了，旁边就是两瓶洗柱子的有机溶剂啊，咱到底断不断？", kind: "other" }
        ],
        prompt: "烟越来越浓，阿明死盯着电脑等导出最后 40 秒，这时候你先做哪一步？",
        choices: [
          { id: "le1_evac", text: "别等数据了，先大声叫同组的人停手退到安全视线处", tag: "先叫人撤开", riskDelta: -10, isOptimal: true, feedback: "大家往门口退了两步，这时候才有视野看清配电箱和实验台旁的瓶瓶罐罐。", next: "act2_clue" },
          { id: "le1_pull", text: "不想等总闸，自己弯腰凑过去伸手直接去拔那个冒烟的插头", tag: "近身徒手拔插", riskDelta: 18, feedback: "插头塑料壳已经发烫化胶，烫得你缩回手，先退半步看看门口开关再定。", next: "act2_clue" },
          { id: "le1_wait", text: "陪着阿明一起盯着屏幕倒数四十秒，想着导出完成再一齐关机", tag: "等完这 40 秒", riskDelta: 24, feedback: "才过去十几秒，插座啪地甩出一串电火花，黑烟一下把灯罩都熏黑了。", next: "act1_relaxed" }
        ],
        relaxedBranch: {
          lines: [{ speaker: "实验室现场", text: "插座窜出蓝色电火花，焦糊味瞬间呛得人咳嗽，墙上的报警器眼看要响了。", kind: "alert" }],
          prompt: "明火刚冒出头，现在必须几秒内看清现场条件：",
          choices: [
            { id: "ler_check", text: "先退到门口看一眼台面试剂、总电源和灭火器位置", tag: "退到门口看清", riskDelta: -6, isOptimal: true, feedback: "退到出口边缘摸清状况，比闷头乱冲安全得多。", next: "act2_clue" },
            { id: "ler_water", text: "转身想去提水池边的塑料水桶泼过去压一压火星", tag: "想提水泼火", riskDelta: 24, feedback: "水桶刚拿在手里就被另一名同学吼住——电火泼水极危险，先查清现场再出手。", next: "act2_clue" },
            { id: "ler_save", text: "还弯着腰伸手往机箱后面拔阿明那个 U 盘", tag: "回头拔 U 盘", riskDelta: 20, feedback: "一股黑烟扑面而来呛得睁不开眼，只好空手退往门口。", next: "act2_clue" }
          ]
        }
      },
      expAct2Clues: {
        title: "先看清这三样再动手",
        prompt: "点击查看现场条件（至少核查 2 处再做决定）：",
        lines: [{ speaker: "现场情况", text: "实验室的电器边上一般有试剂也有灭火器，不能盲目扑。", kind: "system" }],
        clues: [
          { id: "lc1", icon: "01", title: "看看旁边架子上的试剂瓶", summary: "确认插座半米内放着什么", verifyDetail: "架子上摆着两瓶易燃有机溶剂，只要明火靠过去不到半米就会猛烈爆燃。", riskDelta: -6, intelKey: "reagent", intelValue: "半米内有易燃有机溶剂" },
          { id: "lc2", icon: "02", title: "找准门口总电源箱在哪", summary: "看清进门手边的配电闸", verifyDetail: "总电闸就在进门左手墙上，远离冒烟实验台，撤出门外前顺手就能拍断总电。", riskDelta: -10, intelKey: "power", intelValue: "门口总闸可安全拍断" },
          { id: "lc3", icon: "03", title: "确认适用什么灭火器材", summary: "看水桶、泡沫和二氧化碳的区别", verifyDetail: "带电设备加上有机溶剂绝对不能用水泼！必须在断电后用二氧化碳或干粉灭火，烟大就立刻撤离。", riskDelta: -10, intelKey: "ext", intelValue: "带电禁水，可用CO2或干粉" }
        ]
      },
      expAct2: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "同组阿明", text: "门口总闸就在手边！但火苗离试剂架没剩两指远了，咱现在先干嘛？", kind: "other" }],
        prompt: "小火苗离试剂架极近，门口开关清晰可达，你怎么做？",
        choices: [
          { id: "le2_cutoff", text: "喊大伙先撤到走廊拨 119，自己顺手拍掉门口总闸再退出", tag: "先撤人并断总闸", riskDelta: -18, isOptimal: true, feedback: "人先全部退到走廊，总电一断火花马上弱下来，119 和老师也已经在路上。", next: "act3_final" },
          { id: "le2_run_silent", text: "直接跑出门走廊，既没拉门口总闸也没打报警电话，先发微信问老师怎么办", tag: "没断闸只发微信", riskDelta: 12, feedback: "人是出来了，但插座还带着电滋滋冒火，晚上老师未必能秒回微信消息。", next: "act3_final" },
          { id: "le2_water", text: "拿旁边水盆接半盆自来水直接往冒火的插座上泼过去", tag: "带电拿水泼", riskDelta: 34, feedback: "水碰上带电电路瞬间炸出强弧光，火星飞溅差点灼伤眼睛并引燃了旁边溶剂，现场失控报警！", next: "danger_incident" }
        ]
      },
      expAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "保卫处/119 接线员", text: "已收到火警！先问清楚：屋里还有没人？里面放了什么试剂？你们现在在几楼哪里？", kind: "system" }],
        prompt: "你们都撤到外头了，接下来应对救援电话怎么说、怎么做？",
        choices: [
          { id: "le3_clear", text: "说清楼宇房号、电气起火已拉闸、桌上有易燃有机溶剂且人已全撤出，绝不折返并去路口迎车", tag: "报清危险品不返场", riskDelta: -16, isOptimal: true, feedback: "消防员一听有有机溶剂立刻带齐对应装备冲进房间，没让火靠上试剂架就彻底灭掉了。", next: "safe_perfect" },
          { id: "le3_vague", text: "急着喊了一句“我们实验室着火了快来救火”就挂电话站在楼门等", tag: "没说清房间和试剂", riskDelta: 8, feedback: "消防车到了楼下还得逐层打听房号和里面危化品，耽误了好几分钟。", next: "warning_delayed" },
          { id: "le3_back", text: "突然想起阿明记录本和自己手机还在桌上，趁走廊烟不大溜回去摸一把", tag: "返场拿东西", riskDelta: 32, feedback: "门一推开新鲜空气涌入，屋里呛人黑烟直接把视野封住，差点吸伤嗓子。", next: "danger_incident" }
        ]
      },
      expEndings: {
        safe_perfect: { grade: "S", outcome: "safe", badge: "处理果断", title: "舍得数据保住人，报清试剂快速控火", summary: "你不跟数据赌命，先拉人撤出、拍断门口总闸，禁止泼水并在电话里把房号和有机试剂交代清楚。", review: "实验室火情最怕三个念头：等几十秒存个数据、拿水顺手泼一下、出门后又记挂手机冲回去。", advice: ["跑通再久的数据也没人命重要，冒烟即停手撤人", "熟悉自己实验室总电闸与二氧化碳灭火器在哪", "报火警务必提一句“屋里有没有易燃试剂和气瓶”"], keyActions: ["弃数据撤人", "安全拍断总闸", "电火不泼水", "报清危化品不折返"] },
        warning_delayed: { grade: "B", outcome: "warning", badge: "细节漏报", title: "人都撤出来了，险情通报慢了一步", summary: "撤离本身保住了大家平安，但中间有疏忽或没给 119 报清楚门牌和有机溶剂种类。", review: "给消防员提前报一句屋里放了什么试剂，能直接帮他们挑对灭火剂防止爆燃。", advice: ["记住自己课题组门口安全牌上的负责老师电话和危化品种类"], keyActions: ["报准门牌号", "说清内部试剂", "在楼外接应救援"] },
        danger_incident: { grade: "C", outcome: "danger", badge: "遭遇险情", title: "泼水引弧或回头拿物造成次生伤害", summary: "对着带电插座泼水、或者安全撤出来以后又开门回去抢本子电脑，直接卷进危险。", review: "九成实验室意外加重都是“觉得能抢回一点东西”或者用错了灭火手段。", advice: ["电火严禁拿水扑", "关上门撤到楼外后绝不再回去"], keyActions: ["不折返拿物", "严禁带电泼水", "生命放第一"] }
      },
      helperIntelFields: [
        { id: "mood", label: "搭档状态", value: "阿明不肯关机，边上还有同学准备去接水", tone: "danger" },
        { id: "risk", label: "最大威胁", value: "电火花紧贴溶剂瓶，随时有人泼水", tone: "danger" },
        { id: "verify", label: "配合点", value: "待制止泼水并指向门口配电箱", tone: "muted", lockedUntilClue: "lhc1" },
        { id: "support", label: "联动部门", value: "导师/安全员 / 保卫处 / 119", tone: "safe" }
      ],
      helperAct1: {
        lines: [{ speaker: "同组阿明", text: "等会儿！这一整晚实验马上导完了！小刘快拿水盆接水过来帮我压一下插头那块！", kind: "other" }],
        prompt: "一个死守电脑不关、另一个去端水盆泼插座，你开口先吼住谁、怎么说？",
        choices: [
          { id: "lh1_command", text: "“水盆放下会电死人的！阿明数据明天重测，都跟我往门口总闸那撤！”", tag: "先喊停水盆并指出口", riskDelta: 26, isOptimal: true, feedback: "清晰直接的一声吼让端水盆的同学立刻停步，阿明也终于抬头看到往上升的黑烟。", next: "act2_clue" },
          { id: "lh1_hesitate", text: "“数据跑了一宿确实怪可惜的，你们要不看着差不多抓紧弄一下？”", tag: "跟着犯犹豫", riskDelta: -18, feedback: "话音没落，插座砰地爆出一簇蓝火，把大伙吓得全往后退。", next: "act2_clue" },
          { id: "lh1_alone", text: "谁也懒得理，自己抄起墙角灭火器就往冒烟的实验台下面冲", tag: "自己提罐独冲", riskDelta: -26, feedback: "连里面通没通电、用啥灭火器都没看清，靠近直接被一股焦烟呛得猛咳。", next: "act2_clue" }
        ]
      },
      helperAct2Clues: {
        title: "带着同组几人认清下面三点",
        prompt: "边往门口退边让大伙明白为什么，至少核查 2 处：",
        lines: [{ speaker: "现场情况", text: "几个同学被烟熏得慌乱，你指着出口带大家理顺顺序。", kind: "system" }],
        clues: [
          { id: "lhc1", icon: "01", title: "泼水为什么最要命", summary: "说清电火遇到水的后果", verifyDetail: "带电线加上有机溶剂一旦遇水，不仅导电伤人，还可能把漂浮油火泼得满桌都是。", riskDelta: 12, intelKey: "verify", intelValue: "已按住端水盆动作" },
          { id: "lhc2", icon: "02", title: "总电闸就在撤退门边", summary: "不用回桌边就能彻底断电", verifyDetail: "门左手边的总电闸一拍就断，比往实验台里面凑过去拔插头安全百倍。", riskDelta: 12, intelKey: "risk", intelValue: "确认出门顺手能拉总闸" },
          { id: "lhc3", icon: "03", title: "报案必须顺带提危化品", summary: "核对报警要交底的内容", verifyDetail: "除了房号，要紧盯着说清有易燃有机溶剂、目前全组都退出到走廊。", riskDelta: 10, intelKey: "mood", intelValue: "同组同学稳定下来听从撤离" }
        ]
      },
      helperAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "同组阿明", text: "腿软了……全组四个人刚才一起退到走廊外，门也顺手关好了，现在还有啥遗漏没？", kind: "other" }],
        prompt: "大家都站在门外走廊了，你最后帮着怎么稳妥收尾？",
        choices: [
          { id: "lh3_close", text: "数清四个人都在，直打 119、保卫处和导师电话报试剂情况，站门口盯死不准人回去", tag: "点人报警且守住门", riskDelta: 20, isOptimal: true, feedback: "全组清点一个不落，救援带着干粉/CO2冲进来时火苗还没漫过试剂架。", next: "helper_perfect" },
          { id: "lh3_text", text: "在课题组微信群发了句“插座冒烟我们出来了”，然后站走廊里等导师看到回复", tag: "光在群里留句话", riskDelta: -10, feedback: "快十点了导师手机调静音没及时看群，耽误了前几分钟最宝贵的报警时间。", next: "helper_partial" },
          { id: "lh3_reenter", text: "隔着门缝看着烟小了点，陪着阿明推开门想进去关一下他那台电脑", tag: "陪他推门回去", riskDelta: -28, feedback: "门一打开空气灌进去，屋里复燃的烟火一下扑了出来。", next: "helper_failed" }
        ]
      },
      helperEndings: {
        helper_perfect: { grade: "S", outcome: "safe", badge: "稳住全组", title: "拦住泼水救下同组，点名报警严防返场", summary: "你在最乱的时候吼停了水盆和贪数据，带大家拍掉门口总闸出来，点清人数报准危化品还看住大门。", review: "实验室里只要有一个人清醒稳住顺序，整屋人的伤亡就能直接降到零。", advice: ["做实验前扫一眼总电闸和门外走道", "火情发生时先数人头、直打电话、死守门不放人回去"], keyActions: ["喊停泼水", "拉门口总闸", "点清同组人数", "直拨119并守门"] },
        helper_partial: { grade: "B", outcome: "warning", badge: "帮了一半", title: "人全部带了出来，报警速度差了一拍", summary: "同组都没受伤是底线，但前面略显犹豫或只依赖发群消息，错过了电话报警第一时间。", review: "火情不等人，微信群留言绝对替代不了直接打 119 和保卫处电话。", advice: ["碰到火情千万别等导师发微信回话再报警"], keyActions: ["先打救援电话", "点清人数"] },
        helper_failed: { grade: "C", outcome: "danger", badge: "酿成二次险情", title: "乱冲或陪着推门返场引发危险", summary: "自己提着灭火器闷头单干，或者陪着阿明再次开门进去找电脑，把自己搭回危险里。", review: "带门逃出来以后，千万别替任何人陪着“回去瞄一眼”。", advice: ["不盲目在烟雾未明时自己冲进去", "门外守好绝不重推开火场门"], keyActions: ["不陪着返场", "不盲干扑救"] }
      },
      observerIntelFields: [
        { id: "source", label: "资料来源", value: "高校实验室火灾通报整理", tone: "neutral" },
        { id: "type", label: "涉及场景", value: "实验室安全 · 电器起火", tone: "danger" },
        { id: "goal", label: "复盘重点", value: "找出误区和实验室火警报警项", tone: "safe" }
      ],
      observerStage1: {
        title: "第一步 · 挑出事件里的致命隐患",
        instruction: "下面是实验室险情前后记录，选出真正把事情推向失控的 3 处异常：",
        logs: [
          { id: "ll1", time: "21:30", speaker: "现场照片", text: "冒烟的仪器插排不到半米旁摆着两瓶未收纳的易燃有机试剂。", isRedFlag: true, reason: "电火花一旦窜出去就能引燃近旁的挥发有机溶剂，极易轰燃。" },
          { id: "ll2", time: "21:31", speaker: "同组日程", text: "几名学生原本约好做完实验一起去校门外喝碗热汤。", isRedFlag: false, reason: "日常下班约饭安排，不是起火原因。" },
          { id: "ll3", time: "21:32", speaker: "当事人回忆", text: "“数据跑了一晚上了，坚持等最后四十秒导出完再拔线。”", isRedFlag: true, reason: "四十秒足够让小电火变成呛人浓烟，贪恋数据是常见延误理由。" },
          { id: "ll4", time: "21:33", speaker: "目击记录", text: "一名同学顺手去水池接了水盆准备朝冒火插座泼过去。", isRedFlag: true, reason: "带电设备叠加有机溶剂绝对禁水，一泼就会触电或把火炸开。" },
          { id: "ll5", time: "21:34", speaker: "房间布局", text: "实验室门口过道没堆东西，总配电箱就装在门框手边。", isRedFlag: false, reason: "正常完备的防灾设计，属于逃生有利条件。" }
        ]
      },
      observerStage2: {
        title: "第二步 · 选出最安全划算的出手点",
        instruction: "哪一刻果断动作能最省事地压住这场事故？",
        nodes: [
          { id: "ln1", label: "21:30 刚闻焦味看见白烟时就放弃等数据，全组撤出顺手拍断门口总闸", desc: "此时还没蹿明火，一断电往往直接消停，设备保得最多。", isBest: true, feedback: "最准。刚冒白烟一秒放弃数据并拍断总闸，几乎零伤亡还能保住旁边大部分仪器。" },
          { id: "ln2", label: "21:33 等明火舔到插座壳融化、黑烟冒出后才退出来打 119", desc: "人是保住了，但实验室台面和天花板被严重熏烤。", isBest: false, feedback: "虽说守住了人命底线，却平白多扛了一轮毒烟和较大财产损耗。" },
          { id: "ln3", label: "已经站到走廊上又记起 U 盘折回去打开房门拔电脑", desc: "空气对流会引来轰燃回火，拿自己命赌一个小 U 盘。", isBest: false, feedback: "绝对不能干的逆行。" }
        ]
      },
      observerStage3: {
        title: "第三步 · 打 119 和保卫处电话必须说哪 4 点",
        instruction: "遇到实验室起火，拨通救援电话后哪 4 件事必须第一时间交代明白？",
        options: [
          { id: "lr1", text: "具体哪栋楼、几层以及几号房间", required: true, feedback: "避免消防车在校园里找楼找房间耽误分秒。" },
          { id: "lr2", text: "起火原因属于电气设备，以及有没有拍断总电源", required: true, feedback: "让救援人员提前决定带二氧化碳还是泡沫还是水枪。" },
          { id: "lr3", text: "实验室里放了哪些易燃有机试剂或高压气瓶", required: true, feedback: "防止救援进门遇到未预警的爆燃或爆瓶。" },
          { id: "lr4", text: "现在屋里还有没有人，是不是已全体撤到外面", required: true, feedback: "确定是先强攻搜救人员，还是直接压火。" },
          { id: "lr5", text: "先拿实验室灭火毯把自己电脑和主机全包起来免得弄脏", required: false, feedback: "人先出去保命最重要，包电脑不仅耽误逃生也抢不了救火。" },
          { id: "lr6", text: "电话里紧张只说“着火了快派人”，想着到了楼下自然看得出烟", required: false, feedback: "校区大、实验楼多，没说清具体房间会白白耗掉几分钟车程。" }
        ]
      },
      observerEndings: {
        observer_excellent: { grade: "S", outcome: "safe", badge: "复盘到位", title: "摸清了实验室电火与试剂叠加的风险脉络", summary: "你准确看破了救数据延误、带电泼水的两大死穴，也掌握了先断总电、讲清危化品报警的规范。", review: "进任何实验室，看一眼总电闸在哪里、安全出口在哪边，习惯了就不慌。", advice: ["电火千万不泼水，撤出来千万别回去", "报警先说楼栋房号 + 是否断电 + 有啥危化品"], keyActions: ["舍数据断电", "电火不泼水", "报清房号试剂"] },
        observer_good: { grade: "A", outcome: "safe", badge: "完成复盘", title: "理顺了实验室起火的基本自救顺序", summary: "记住遇到插座冒烟不要犹豫等数据，往外撤时拍断总电并说清房间危化品。", review: "平时多看一眼安全卡上的责任人和危险品清单，关键时刻直接用上。", advice: ["记熟门口总闸位置及安全员电话"], keyActions: ["保人后保物", "不水泼电火", "报警说细"] }
      }
    }),

    "fire-evacuation-blocked-003": makeRichCase({
      duration: "3 分钟", difficulty: 2, intelTitle: "教学楼疏散情况", intelBadge: "逃生通道", actorName: "浩然", actorRole: "同班同学", expInitMeter: 36,
      intelFields: [
        { id: "location", label: "当前位置", value: "公教楼/教学楼三层走廊（西侧飘烟）", tone: "warn" },
        { id: "exit", label: "两侧楼梯", value: "待查看（西侧物料堆放与东侧通道）", tone: "muted", lockedUntilClue: "ec1" },
        { id: "elevator", label: "电梯状况", value: "待查看（火警状态下电梯安全）", tone: "muted", lockedUntilClue: "ec2" },
        { id: "smoke", label: "过烟姿势", value: "待查看（烟气高度与呼吸保护）", tone: "muted", lockedUntilClue: "ec3" },
        { id: "rally", label: "楼外点名", value: "楼前广场空地（保卫处23508962·85358962）", tone: "safe" }
      ],
      expAct1: {
        lines: [
          { speaker: "教学楼现场", text: "警铃猛地响彻三楼走廊，西头教室门缝飘出白烟，带着刺鼻的焦味。", kind: "alert" },
          { speaker: "同学浩然", text: "这会不会又是演习啊？我笔记和电脑还在隔壁教室呢，而且坐电梯下去才十几秒吧？", kind: "other" },
          { speaker: "走廊动静", text: "隔壁几间教室陆续有人推门往外探头，也有人还想回桌上收拾书包。", kind: "system" }
        ],
        prompt: "铃声刺耳且已经闻到真实焦烟味，面对同学想折返拿电脑和坐电梯，你怎么选择？",
        choices: [
          { id: "e1_stair", text: "别猜演习也不进教室，立刻招呼身边人朝安全指示牌方向退", tag: "不犹豫快撤", riskDelta: -10, isOptimal: true, feedback: "只要看到真实烟雾就按真火处理，你们先脱离西侧起烟区去确认出口。", next: "act2_clue" },
          { id: "e1_peek", text: "犹豫是不是误报，站走廊边张望一会看别人动不动再说", tag: "站在原地观望", riskDelta: 10, feedback: "三五秒功夫烟气漫过头顶半层，前面楼梯口的人流一下子全动起来了。", next: "act2_clue" },
          { id: "e1_bag", text: "觉得只要十秒就能拿上书包，贴着墙逆人流折回教室拎电脑", tag: "逆人流拎电脑", riskDelta: 24, feedback: "刚抓着电脑跑回走廊，西头常用的那个楼梯门口已被几个社团展架挤堵住了。", next: "act1_relaxed" }
        ],
        relaxedBranch: {
          lines: [{ speaker: "现场情况", text: "常用西出口半边通道堆着活动用的大展板，几十人一下挤在狭窄处挪不动步，后头还在往里涌。", kind: "alert" }],
          prompt: "西侧楼梯口快被堵死了，必须几秒内看清周围路况：",
          choices: [
            { id: "er_check", text: "别硬往前挤，抬头顺着绿牌确认另一侧备用通道", tag: "看绿牌换备口", riskDelta: -6, isOptimal: true, feedback: "冷静停半步回头扫绿牌，总比闷头往前轧人堆强。", next: "act2_clue" },
            { id: "er_push", text: "跟着人流使劲往前挪，指望大家挤一挤很快就能穿出西门", tag: "挤进人堆里", riskDelta: 20, feedback: "前面有同学被展板底座绊了一个趔趄，人堆晃得人站不稳。", next: "act2_clue" },
            { id: "er_elev", text: "见楼梯太挤，转身跨两步去按旁边还没断电的客梯下行键", tag: "想去按电梯", riskDelta: 26, feedback: "同楼老师刚好路过一把喊住你们：“火警绝对别进电梯！”先确认安全路线吧。", next: "act2_clue" }
          ]
        }
      },
      expAct2Clues: {
        title: "先看清这三条逃生条件",
        prompt: "烟雾上来时人最容易瞎跑，点击确认（至少查看 2 项）：",
        lines: [{ speaker: "现场情况", text: "走廊灯变暗，绿色疏散牌和两侧门口状况一目了然。", kind: "system" }],
        clues: [
          { id: "ec1", icon: "01", title: "比较西楼梯和东楼梯情况", summary: "看走廊两头指示牌和人流", verifyDetail: "西楼梯正对冒烟区又堆着展板堵人；东头另一部安全楼梯指示灯亮着、完全畅通且没烟。", riskDelta: -12, intelKey: "exit", intelValue: "西门挤且有烟，东楼梯畅通" },
          { id: "ec2", icon: "02", title: "确认电梯还能不能坐", summary: "核对火警状态电梯风险", verifyDetail: "起火时电梯随时断电迫降把人憋在黑厢里，电梯井还会像烟囱一样直灌毒烟，坚决不能用。", riskDelta: -8, intelKey: "elevator", intelValue: "可能迫降充烟，严禁乘坐" },
          { id: "ec3", icon: "03", title: "过烟区要注意什么姿势", summary: "看走廊顶部的烟气飘向", verifyDetail: "热毒烟气全飘在上半截，低着头捂住湿布或衣袖弯腰贴墙快步走，能少吸进大量呛烟。", riskDelta: -8, intelKey: "smoke", intelValue: "掩口鼻弯腰贴墙下楼" }
        ]
      },
      expAct2: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "校园广播", text: "请教学楼师生注意，西楼梯口暂时受阻，请沿东侧安全出口有序下楼撤离。", kind: "system" }],
        prompt: "走廊中段烟开始变沉，旁边还有同学举着手机拍烟雾耽误通行，你怎么选？",
        choices: [
          { id: "e2_east", text: "捂紧口鼻弯腰带大家往东楼梯走，顺便催一声“收手机快往下走”", tag: "低姿改走东楼梯", riskDelta: -18, isOptimal: true, feedback: "绕开西门口堵点后东楼梯一路畅通，大家没发生任何摔倒顺利出了大楼。", next: "act3_final" },
          { id: "e2_wait", text: "站在分岔口看着前面挤着，想着等西门人流松了再跟着过去", tag: "原地等西口松动", riskDelta: 16, feedback: "等这半分钟吸进两口刺鼻烟雾咳不停，最后还是跟着疏导老师绕往东楼梯。", next: "act3_final" },
          { id: "e2_elevator", text: "嫌东楼梯走太远，看到电梯灯居然还亮着，咬牙钻进去按了一楼", tag: "钻进电梯下楼", riskDelta: 35, feedback: "刚下到二楼整层联动断电，电梯咔一声卡在半空，轿厢缝里直钻黑烟，只能困在厢内等破拆救援！", next: "danger_incident" }
        ]
      },
      expAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "班级安全员", text: "你们班到齐了吗？刚才见浩然回教室拎过一回电脑，现在广场队列里少他一个！", kind: "alert" }],
        prompt: "集合点清点发现少了一个同学，最后这一步怎么决定？",
        choices: [
          { id: "e3_report", text: "绝不回楼找人，马上找消防或保卫老师报出姓名、三楼位置和西口堵物", tag: "上报缺员和堵点", riskDelta: -18, isOptimal: true, feedback: "消防队员戴着空呼器直扑三楼很快把蹲在角落的浩然扶出来，堵路的展板也随后清走了。", next: "safe_perfect" },
          { id: "e3_silent", text: "以为浩然跟别班同学凑一块儿去了，清点时没好意思大声报错", tag: "漏报少人", riskDelta: 14, feedback: "白白耽误了宝贵搜救时间，直到有人听到窗边拍玻璃呼救才赶上去。", next: "warning_delayed" },
          { id: "e3_rushback", text: "急糊涂了，甩开安全员自己闷头冲回三楼教学楼里去捞他", tag: "空手冲回烟里", riskDelta: 34, feedback: "没防护冲进去几十米就呛得辨不清门朝哪开，反而多出一个人等救。", next: "danger_incident" }
        ]
      },
      expEndings: {
        safe_perfect: { grade: "S", outcome: "safe", badge: "走对路线", title: "不坐梯不拿包，到外头准确报错救回同伴", summary: "你不跟演习赌运气，果断改走畅通东楼梯、低姿躲烟，点清人头后立刻给专业消防报了位置与通道堵塞。", review: "火场里九成拥挤和伤亡都来自三件事：回去拎电脑、坐电梯赌快、到了门口不走还要拍视频。", advice: ["进一栋新教学楼顺眼看两个不同朝向的安全门", "平时发现消防通道堆满活动展板直接顺手拍张照报给物业或保卫处", "安全出来发现少了谁，交给带氧气罐的专业队伍，自己绝不回去"], keyActions: ["不坐电梯不返场", "果断改走畅通口", "弯腰掩鼻护呼吸", "楼外报错缺员"] },
        warning_delayed: { grade: "B", outcome: "warning", badge: "集合漏报", title: "自己安全跑出来了，点名时多留个心眼更好", summary: "人平安到了广场，但之前在走廊犹豫观望、或者发现少了同学没立刻大声报错。", review: "楼外点名不是走形式，是能在十秒内把“差谁、刚才最后在哪一层”交到消防手里。", advice: ["真少人必须当场报给现场穿制服的安全员或老师，宁可多核实一次别猜他去别班了"], keyActions: ["清点大声报缺员", "提醒堵塞口在哪"] },
        danger_incident: { grade: "C", outcome: "danger", badge: "被困烟区", title: "坐电梯卡半空或逆行冲回楼里找人", summary: "图省劲钻进火警电梯被断电憋在厢里，或者没防护往浓烟走廊回跑寻人失去方向。", review: "浓烟一分钟放倒人的速度远超明火，绝不要在火场里用普通电梯，也别光着脸回去找人。", advice: ["牢记电梯井火警断电+灌烟，绝不进", "找到安全地点等专业人员上楼搜人"], keyActions: ["死守不坐电梯", "不逆行返场", "专业搜救"] }
      },
      helperIntelFields: [
        { id: "mood", label: "同伴想法", value: "浩然硬要回教室抱书包，还准备去按电梯", tone: "danger" },
        { id: "risk", label: "走廊状况", value: "西口一堆人堵着，前排有人举手机录像", tone: "warn" },
        { id: "verify", label: "带路关键", value: "待一起确认另一边畅通楼梯", tone: "muted", lockedUntilClue: "ehc1" },
        { id: "support", label: "目标", value: "领大家别推搡、安稳走到楼前广场", tone: "safe" }
      ],
      helperAct1: {
        lines: [{ speaker: "同学浩然", text: "帮我挡一下门！笔记本里全是我这学期实验，半分钟就抓出来，楼道那头电梯好像还能坐！", kind: "other" }],
        prompt: "同学转身往回挤，旁边人堆又闹哄哄的，你作为旁边的朋友怎么拉他？",
        choices: [
          { id: "eh1_pull", text: "一把拽住他书包带：“数据明天能重来人不行，电梯火警一会卡死，跟我走绿牌那头！”", tag: "拽住不放指绿牌", riskDelta: 24, isOptimal: true, feedback: "手臂一沉被你拉住，浩然听到电梯要卡死终于停住回头跟上了你。", next: "act2_clue" },
          { id: "eh1_push", text: "扯开嗓子喊一声“真烧过来了快挤啊！”顺势推前面的同学让路", tag: "大喊大推让路", riskDelta: -26, feedback: "这一喊一推差点让楼梯口第一排同学栽倒，好在旁边有人扶了一把才没滚下去。", next: "act2_clue" },
          { id: "eh1_letgo", text: "“那你快去快回啊，我在三楼楼梯口数着二十秒等你！”", tag: "真站在门口等他", riskDelta: -20, feedback: "站着等这半分钟烟气直灌过来，差点连你自己都要跟着吸呛烟。", next: "act2_clue" }
        ]
      },
      helperAct2Clues: {
        title: "带着吓懵的同学一起确认逃生路径",
        prompt: "楼道有点乱，带大家看清这三点再往下撤（至少查 2 处）：",
        lines: [{ speaker: "现场情况", text: "慌神的人需要你一句明确话定下来往哪迈步。", kind: "system" }],
        clues: [
          { id: "ehc1", icon: "01", title: "挑人少畅通的那侧楼梯", summary: "跳过堆着展板的西侧安全门", verifyDetail: "东侧备用楼梯指示牌亮得清楚，门也没任何堆放物，走起来一点不拥挤。", riskDelta: 12, intelKey: "verify", intelValue: "找到畅通的东侧备用梯" },
          { id: "ehc2", icon: "02", title: "叫停门口举手机拍烟的人", summary: "别让看热闹的挡死出口", verifyDetail: "提醒两句“手机收起来快往后走”，卡在门口的几个同学跟着加快了步子。", riskDelta: 10, intelKey: "risk", intelValue: "疏散人流走动起来" },
          { id: "ehc3", icon: "03", title: "带着大家弯腰护住口鼻", summary: "防烟雾顺喉咙呛进肺里", verifyDetail: "拿校服或袖口捂严嘴巴鼻子低头贴墙跟着下，明显舒服得多。", riskDelta: 10, intelKey: "mood", intelValue: "同学冷静跟着排好队下楼" }
        ]
      },
      helperAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "班级安全员", text: "你们终于下来了！快帮忙数数人齐没，刚才三楼西门口那堆木展架太害人了！", kind: "other" }],
        prompt: "大家安稳站到楼前广场了，最后还有哪件收尾的事别漏？",
        choices: [
          { id: "eh3_finish", text: "帮着按宿舍名单点人确认没掉队，立刻指给消防与保卫“三楼西出口有木架堵死”", tag: "点名且报清堵口", riskDelta: 20, isOptimal: true, feedback: "人头全齐了，消防上楼前提前知道堵点位置，省了不少破拆找路时间。", next: "helper_perfect" },
          { id: "eh3_leave", text: "反正自己和浩然完完整整出来了，找个花坛坐着歇会刷手机等通知", tag: "出来坐着不管", riskDelta: -8, feedback: "自己这边平安了，不过西出口堵着木架的事没及时提醒上去的救援队员。", next: "helper_partial" },
          { id: "eh3_back", text: "听说还有个同学没下来，拽着浩然俩人又顺着边门跑回三楼想自己拉人", tag: "俩人跑回楼里", riskDelta: -30, feedback: "两个人都没带面罩防烟用具，走到二楼半就因为浓烟太呛困在楼道里。", next: "helper_failed" }
        ]
      },
      helperEndings: {
        helper_perfect: { grade: "S", outcome: "safe", badge: "带对整队", title: "稳住同学，拐对备用梯，下楼报错堵点", summary: "你死死拉住想拿电脑的浩然，顺便提醒堵门拍视频的人流，走东侧备用口平安下来还指明了堵塞位置。", review: "火场跑出去不是全靠快，不挤、不拍视频、有人顺口指个亮门就能救一大帮人。", advice: ["慌乱楼梯口只喊“往右/往东走，别推”，越喊着火越乱", "到外头马上把出口堵死情况告诉现场安保"], keyActions: ["死拉住取物同学", "带路走备用楼梯", "楼外报清堵点"] },
        helper_partial: { grade: "B", outcome: "warning", badge: "帮了一半", title: "人带下楼了，出口堵点差点忘了跟老师讲", summary: "带出了身边的同伴，但出来后没协同点数或者漏了说明哪个安全门被物资堵着。", review: "安全落地后多跟现场消防说一句哪道门过不去，能少折腾很多搜救员。", advice: ["养成撤出来后对点人头+反馈哪堵路的习惯"], keyActions: ["广场清点人数", "反映通道堵物"] },
        helper_failed: { grade: "C", outcome: "danger", badge: "险情扩大", title: "大喊推搡引起摔倒，或者拉着人跑回烟里", summary: "一着急在门边猛推人群导致踩踏苗头，或者拉着同学重新冲进三楼。", review: "楼梯间怕的不是火直接烧过来，是前面跌倒一个人整排人压上去。", advice: ["绝对不在窄楼梯上大喊推人", "下了楼就绝不自己跑回浓烟层找同学"], keyActions: ["稳住不推挤", "别拉人回去找"] }
      },
      observerIntelFields: [
        { id: "source", label: "资料来源", value: "教学楼疏散消防复盘", tone: "neutral" },
        { id: "type", label: "涉及场景", value: "消防安全 · 火警疏散", tone: "danger" },
        { id: "goal", label: "复盘重点", value: "挑出堵塞与逃生错动作", tone: "safe" }
      ],
      observerStage1: {
        title: "第一步 · 挑出酿成混乱的细节",
        instruction: "下面是教学楼警铃响后几分钟内的情况，点出导致风险剧增的 3 处异常细节：",
        logs: [
          { id: "el1", time: "10:15", speaker: "监控画面", text: "西侧楼道有白烟飘出，常用安全出口门边堆了半堵墙高的活动木展架。", isRedFlag: true, reason: "生命通道被大型物料卡死一半宽度，人一多极易形成瓶颈踩踏。" },
          { id: "el2", time: "10:16", speaker: "同层记录", text: "有人走过去按电梯下行键，另一个学生扭头往教室跑想拿电脑包。", isRedFlag: true, reason: "火警乘梯和逆着逃生人流回屋取财物，是楼内最危险的两个举动。" },
          { id: "el3", time: "10:17", speaker: "课程情况", text: "三楼东侧阶梯教室此时正常有六十多名学生在听早课。", isRedFlag: false, reason: "日常教学状态，关键还是在警铃响起后的应对。" },
          { id: "el4", time: "10:18", speaker: "监控画面", text: "楼梯入口有几名同学停步拿手机拍烟雾，后方队伍开始拥堵推搡。", isRedFlag: true, reason: "窄门边停顿拍照会把整排人压死在身后，迅速诱发推挤踩踏。" },
          { id: "el5", time: "10:19", speaker: "消防设施", text: "东侧楼梯口绿色安全出口牌长亮，门外楼道畅通无杂物。", isRedFlag: false, reason: "正常有效的疏散指引与安全路径。" }
        ]
      },
      observerStage2: {
        title: "第二步 · 选出最根本的干预时间",
        instruction: "哪种做法最能从源头避免西门推挤踩踏？",
        nodes: [
          { id: "en1", label: "平时布展严禁占着安全门堆展板；响铃当口不猜演习，顺指示走畅通门", desc: "平时路通着、响铃立刻走，拥挤情况根本不会发生。", isBest: true, feedback: "治本又直接。通道平时就空着，真响铃时也不拿“会不会是演习”赌时间。" },
          { id: "en2", label: "等挤到西门口卡住动不了了再回头改走东楼梯", desc: "哪怕调头成功，也已经跟身后赶来的人流面对面撞上了。", isBest: false, feedback: "属于不得已改道，早两眼看好指示牌压根不用挤进西门。" },
          { id: "en3", label: "跑出广场一查少人了，自己不通知消防直接冲上三楼找", desc: "没有防护装备往回冲，人找不到自己还先呛倒。", isBest: false, feedback: "非专业人士不能反身进烟区找人。" }
        ]
      },
      observerStage3: {
        title: "第三步 · 到楼外安全区后要汇报哪 4 件事",
        instruction: "全队撤到空旷广场后，跟现场老师及消防队通报哪 4 项最实用？",
        options: [
          { id: "er1", text: "点完人后少了谁的姓名，最后看见他在几层哪个位置", required: true, feedback: "专业搜救进门就可以直奔那个点翻找。" },
          { id: "er2", text: "哪边安全门被活动展板木架堵死了一半", required: true, feedback: "提醒消防队破障或者提醒其他楼层绕道走。" },
          { id: "er3", text: "最先从哪间教室门口看见冒出烟雾、大致什么气味", required: true, feedback: "方便第一时间锁定起火位置判断火源。" },
          { id: "er4", text: "有没有同学刚才呛到浓烟或者在拥挤时摔伤需要送医", required: true, feedback: "方便校医院和 120 提前到位照料伤员。" },
          { id: "er5", text: "自己顺手从教室里抢出来电脑有没有在混乱里摔坏", required: false, feedback: "个人财物损失清点放事故彻底稳妥之后再办。" },
          { id: "er6", text: "拍张冒烟楼窗户先发朋友圈和校友群问大家知不知道着哪了", required: false, feedback: "未经证实发全校群只顾讨论容易传谣惹慌，留给专业通报处理。" }
        ]
      },
      observerEndings: {
        observer_excellent: { grade: "S", outcome: "safe", badge: "复盘到位", title: "理清了平时护通道与战时不逆行的纪律", summary: "你抓住了木架占门、坐电梯返屋取物和门口拍照拥堵三条关键细节，明确了广场点名汇报重点。", review: "跑早一分钟什么都不会发生，最贵的东西永远也比不过下楼那两条腿。", advice: ["每次进教学楼习惯性瞄一眼两侧疏散绿牌", "看到平时安全门前堆满桌椅展架就主动反映清理"], keyActions: ["通道空出来", "响铃不坐梯不拿包", "楼外报清缺员"] },
        observer_good: { grade: "A", outcome: "safe", badge: "完成复盘", title: "掌握了教学楼火警逃生核心规则", summary: "记牢不拿东西、不进电梯、走亮绿牌通口、弯腰捂鼻这几条，基本能保住自己安全出楼。", review: "有备无患比跑得快有用。", advice: ["出楼后积极参与点名并报告通道障碍"], keyActions: ["找备用绿牌口", "低姿快步走", "广场点名报信"] }
      }
    }),

    "fire-canteen-oil-pan-004": makeRichCase({
      duration: "3 分钟", difficulty: 2, intelTitle: "食堂后厨情况", intelBadge: "油锅火情", actorName: "帮工师傅", actorRole: "炒菜档口工作人员", expInitMeter: 38,
      intelFields: [
        { id: "location", label: "起火位置", value: "食堂一楼炒菜窗口油锅，火窜向排烟罩", tone: "danger" },
        { id: "oilRule", label: "油锅禁忌", value: "待查看（热油遇到水会怎样）", tone: "muted", lockedUntilClue: "oc1" },
        { id: "valve", label: "正确压火", value: "待查看（燃气开关与锅盖灭火毯）", tone: "muted", lockedUntilClue: "oc2" },
        { id: "crowd", label: "窗口人群", value: "待查看（围观拍照带来的阻碍）", tone: "muted", lockedUntilClue: "oc3" },
        { id: "contact", label: "通报电话", value: "食堂安全主管 / 保卫处(23508962·85358962) / 119", tone: "safe" }
      ],
      expAct1: {
        lines: [
          { speaker: "食堂现场", text: "中午吃饭高峰期，窗口后厨一口油锅轰地冒出高火焰，直往上舔着油烟罩。", kind: "alert" },
          { speaker: "帮工师傅", text: "坏了烧起来了！小伙子帮我递一下旁边那盆水过来，泼进去先把火压下！", kind: "other" },
          { speaker: "窗口外面", text: "排着队打饭的五六个同学端着餐盘凑在玻璃前举手机拍照，堵住了侧面进门的路。", kind: "system" }
        ],
        prompt: "档口前围了一排端餐盘举手机看的同学，师傅又急着找水泼油锅，你第一反应怎么来？",
        choices: [
          { id: "o1_stop", text: "直接大声喊“热油别碰水会炸！”，顺便摆手让前面同学快退开让道", tag: "吼停泼水让道", riskDelta: -12, isOptimal: true, feedback: "这一嗓子把水盆硬按住了，窗口前的几位同学也赶紧端着盘子往后退。", next: "act2_clue" },
          { id: "o1_watch", text: "怕弄脏衣服先退开两步，举手机站在窗口外看师傅打算怎么处理", tag: "退后举手机看着", riskDelta: 14, feedback: "窗口挤得越来越满，拿灭火毯的工作人员拎着毯子从侧面半天穿不过来。", next: "act2_clue" },
          { id: "o1_water", text: "听着师傅急得满头汗喊帮忙，弯腰伸手帮他去提那盆清水", tag: "伸手帮忙端水盆", riskDelta: 24, feedback: "刚提起水盆边，老厨师一把过来推开你：“疯了啊油着火泼水炸一脸！”", next: "act1_relaxed" }
        ],
        relaxedBranch: {
          lines: [{ speaker: "老厨师", text: "油比水轻还滚烫，水一下锅变蒸汽能把满锅热油炸得整张窗户全是火球！", kind: "alert" }],
          prompt: "吓出一背冷汗，现在退到线外立刻确认清楚正确的处置工具和顺序：",
          choices: [
            { id: "or_check", text: "退到黄线外确认关燃气、盖锅盖和清空通道这三点", tag: "退开核清做法", riskDelta: -6, isOptimal: true, feedback: "理顺了热油灭火的几个正路再搭把手才不添乱。", next: "act2_clue" },
            { id: "or_stand", text: "站在原地吓呆了两秒没动弹，正好挡在取灭火器必经路上", tag: "吓愣住挡住道", riskDelta: 16, feedback: "老厨师挥手催你快闪开过道。", next: "act2_clue" },
            { id: "or_run", text: "扭头闷着声一溜烟往大门口猛跑，带动旁边好几个同学端着热汤惊慌跟着跑", tag: "闷头乱窜惊动人群", riskDelta: 18, feedback: "差点撞翻一碗热汤烫着人，人多地方撤离得喊着别乱撞。", next: "act2_clue" }
          ]
        }
      },
      expAct2Clues: {
        title: "先搞清食堂油锅火的三件事",
        prompt: "点击核查下面三处（至少查 2 项继续）：",
        lines: [{ speaker: "现场情况", text: "油锅烧起来跟普通纸箱着火不一样，用错一招后果差很多。", kind: "system" }],
        clues: [
          { id: "oc1", icon: "01", title: "热油锅绝不能碰水", summary: "看清高温油遇水发生了什么", verifyDetail: "水一进热油立刻沸腾汽化，把燃着的油滴崩飞出去，整片窗口瞬间变火海。", riskDelta: -10, intelKey: "oilRule", intelValue: "严禁泼水，会直接崩炸" },
          { id: "oc2", icon: "02", title: "关气之后靠盖和捂", summary: "找燃气阀、铁锅盖与灭火毯", verifyDetail: "先拧死旁边燃气阀，拿厚金属锅盖或灭火毯从侧面斜着盖严锅口断掉氧气，火就憋死了。", riskDelta: -10, intelKey: "valve", intelValue: "先断气再盖锅盖或灭火毯" },
          { id: "oc3", icon: "03", title: "别挡着灭火通道围观", summary: "看清取餐队伍和过道位置", verifyDetail: "大家挤在窗口前拍视频，不仅容易被飞溅热油烫伤，还会把送灭火器和撤离的走廊挤死。", riskDelta: -8, intelKey: "crowd", intelValue: "清空围观、留出救援道" }
        ]
      },
      expAct2: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "食堂厨师", text: "燃气关了，灭火毯刚压严实！就是黑烟往大厅飘，窗口外还有一排人端着盘子贴着看热闹！", kind: "other" }],
        prompt: "师傅盖严锅口了，大厅烟气有点大，下面你怎么配合？",
        choices: [
          { id: "o2_clear", text: "喊大家放下手机往外散开并通好大门道，同步联系食堂安全主管、保卫处和 119", tag: "引开围观顺带报告", riskDelta: -18, isOptimal: true, feedback: "大家有序退到室外广场，大厅道口空出来，后勤主管和保安很快就赶过来接手了。", next: "act3_final" },
          { id: "o2_watch_near", text: "看锅盖好像罩住了火头也没冒出来，就在档口边站着瞧一眼灭没灭再走", tag: "站窗口边继续看", riskDelta: 12, feedback: "烟罩上面残油温度很高，而且白烟里有一氧化碳，站近处十分不安全。", next: "act3_final" },
          { id: "o2_uncover", text: "看好像没啥黑烟冒出来，叫师傅掀起毯子一角瞄一眼里面彻底息火没有", tag: "催着掀毯看一眼", riskDelta: 30, feedback: "滚烫的油重新接触进新鲜空气，轰地一下又顺着油烟罩蹿出大火球并溅伤窗口旁几人！", next: "danger_incident" }
        ]
      },
      expAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "食堂主管", text: "明火看着压住了，这会儿正是打饭高峰，还有好多学生等着吃午饭呢，先别掀锅盖就开旁边窗口继续炒行吗？", kind: "other" }],
        prompt: "表层看着不冒火了，后续怎么处理烟道与营业？",
        choices: [
          { id: "o3_inspect", text: "绝不能立刻恢复炒菜，配合先封起警戒线等专业人员测温、排查排烟管道无余火", tag: "降温排烟检查再开", riskDelta: -18, isOptimal: true, feedback: "专业测温查出烟道拐角果然还有六十多度余温火星，彻底压凉清理后没出二次复燃。", next: "safe_perfect" },
          { id: "o3_open", text: "觉得表面没火应该稳了，顺着帮腔说开着旁边窗口抓紧给同学把午饭打了", tag: "着急恢复打饭", riskDelta: 18, feedback: "十分钟不到，排烟管道夹层的老油垢受烘烤又蹿出烟火，再次拉响整厅火警。", next: "warning_delayed" },
          { id: "o3_leave", text: "见好像没烧到自己身上直接端着饭盒去隔壁楼吃了，也不跟任何人提一嘴", tag: "自己一走了之", riskDelta: 22, feedback: "现场没人认真把关，留下的滚烫油烟管道下午继续出事。", next: "danger_incident" }
        ]
      },
      expEndings: {
        safe_perfect: { grade: "S", outcome: "safe", badge: "应急有章法", title: "拦住冷水救下窗口，守住通道防复燃", summary: "制止了向热油锅泼水的致命动作，疏散了围观举手机的人群，也没急着掀盖复燃，顺利护住了食堂大家的安全。", review: "厨房油锅灭火就八个字：关火、盖死、别碰水、别早掀。压灭明火后至少静置冷却再掀盖。", advice: ["家里宿舍以后做饭遇上锅着火同样：绝不泼水", "灭火毯/金属盖压上去以后不准好奇揭角偷看，等油彻底凉透", "在食堂遇险先挪开不拍视频，把过道让给拿器材的大师傅"], keyActions: ["死守不泼水", "断气并盖死", "不围观让开道", "防余热复燃"] },
        warning_delayed: { grade: "B", outcome: "warning", badge: "留有余火", title: "眼下压住明火，烟道余温差点重新惹事", summary: "当时没泼水算是躲过爆燃，但过早急着复工或者中间犹豫堵路，让排烟管道暗火留了尾巴。", review: "餐饮火灾多出在油烟道夹层暗火，“没见火苗”不代表下面油锅已经降温安全。", advice: ["起过火的档口排烟罩没测温清洗前不要开灶"], keyActions: ["等自然冷却", "排查排烟管道", "配合警戒清场"] },
        danger_incident: { grade: "C", outcome: "danger", badge: "引发复燃喷溅", title: "好心端水或好奇掀盖，把小火惹成大火", summary: "去端冷水泼锅，或者压灭两秒就急着掀开锅盖透进氧气，导致整片油火崩飞并伤及附近人群。", review: "热油锅着火，好心递水、凑近拍照和掀盖看情况，是伤人最多的三把火。", advice: ["记死热油锅禁止碰水", "灭火毯压实至少冷却几十分钟再查"], keyActions: ["禁止泼水", "严禁提前掀毯", "退到安全外侧"] }
      },
      helperIntelFields: [
        { id: "mood", label: "现场气氛", value: "帮工慌手慌脚在找水，窗口前围满学生", tone: "danger" },
        { id: "risk", label: "最急威胁", value: "端水泼上去瞬间爆炸 + 围观挡路", tone: "danger" },
        { id: "verify", label: "应对要点", value: "待制止水盆并疏开看热闹的队伍", tone: "muted", lockedUntilClue: "ohc1" },
        { id: "support", label: "通道重点", value: "让出走廊给工作人员拎灭火毯", tone: "safe" }
      ],
      helperAct1: {
        lines: [{ speaker: "现场情况", text: "窗口师傅慌着拿盆接水，前面三个排队买饭的男生还举着手机挤到玻璃前录像说“这火蹿真高”。", kind: "other" }],
        prompt: "一边忙着泼水、一边挤着拍照，作为旁边目击同学怎么开口最管用？",
        choices: [
          { id: "oh1_stop", text: "“老师傅别泼水会炸！前面举手机的快让开一条道，让后面灭火毯进来！”", tag: "两头喊住稳场面", riskDelta: 25, isOptimal: true, feedback: "师傅听见“会炸”手猛一抖停住，前面拍视频的两个同学也一下反应过来退散让道。", next: "act2_clue" },
          { id: "oh1_video", text: "赶紧提醒旁边打饭的人快去旁边打水端过来，顺手拍一段发群里报险", tag: "帮着叫水并拍视频", riskDelta: -26, feedback: "找水更是推人进火坑，幸亏里面老师傅喊了一声“拿灭火毯别端水”才止住。", next: "act2_clue" },
          { id: "oh1_yell", text: "一声高喊“食堂煤气罐要炸啦快跑啊！”推开旁边人群就冲向门口", tag: "喊爆炸引发踩踏", riskDelta: -24, feedback: "端着滚烫饭菜的几排同学差点挤撞倒在一起，赶紧收起乱喊稳住现场！", next: "act2_clue" }
        ]
      },
      helperAct2Clues: {
        title: "陪着身边同学看清这三点秩序",
        prompt: "带着大家安全退开、不给救火添堵（至少核对 2 处）：",
        lines: [{ speaker: "现场情况", text: "大家稳住不再贴着窗口后，帮厨和食堂保安正在紧急上阵压火。", kind: "system" }],
        clues: [
          { id: "ohc1", icon: "01", title: "盯住水桶绝不进后厨", summary: "反复确认师傅拿的是毯还是水", verifyDetail: "确认师傅手里的水盆拿开了，正换厚灭火毯和锅盖斜盖锅面，心里踏实一半。", riskDelta: 12, intelKey: "verify", intelValue: "安全换成灭火毯盖压" },
          { id: "ohc2", icon: "02", title: "把通道彻底留给专业器具", summary: "让拎饭盘的同学靠边撤往门口", verifyDetail: "不再堵死通道后，保安拎着两具二氧化碳灭火器和安全警戒线十秒钟就挤进来了。", riskDelta: 12, intelKey: "risk", intelValue: "灭火器具顺畅进场" },
          { id: "ohc3", icon: "03", title: "提醒大家走稳别推撞热汤", summary: "食堂里端滚烫汤碗的人多", verifyDetail: "提醒一句“端汤的放桌上人往大门外慢走”，没人因为躲火摔伤烫伤。", riskDelta: 10, intelKey: "mood", intelValue: "同学们稳当往广场疏散" }
        ]
      },
      helperAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "同行同学", text: "人退到广场上了，刚才慌成一团，我看现在窗里面没明火了，要回去把刚才没吃成的餐盘端出来不？", kind: "other" }],
        prompt: "刚撤到大门外广场，同行同学记挂桌上刚买的饭菜，你怎么拦他？",
        choices: [
          { id: "oh3_full", text: "拦住他别为一份饭往烟里钻，核实有人打了 119 和保卫处并清点同桌同学都没留里面", tag: "拦住取饭确认报险", riskDelta: 20, isOptimal: true, feedback: "几个人老实待在广场等安全主管宣布排烟道完全测温没事后才有序处理，零人烫伤呛伤。", next: "helper_perfect" },
          { id: "oh3_half", text: "把朋友拦住了自己却没顺手问保安是不是已打 119，站在树荫下刷微信等结束", tag: "没核实有没人报警", riskDelta: -8, feedback: "虽说没返回去冒险，不过现场乱哄哄的，还好食堂主管自己及时挂通了保卫处。", next: "helper_partial" },
          { id: "oh3_back", text: "“刚买的排骨还放那呢，烟也不算多浓，咱俩冲进去十秒钟端出来得了！”", tag: "陪他回桌端盘子", riskDelta: -28, feedback: "刚拐回大厅走廊，一股辛辣烧焦的排烟黑雾正迎面扑下来，两人咳着狼狈退出来。", next: "helper_failed" }
        ]
      },
      helperEndings: {
        helper_perfect: { grade: "S", outcome: "safe", badge: "顾全大局", title: "吼住泼水清空通道，不让朋友为一份饭进烟区", summary: "你的两嗓子同时拦住了水盆和堵路围观，还带着买饭的同学有序离开不烫伤，最后踏实拦着没回屋端盘。", review: "人群密集且手里端热汤的地方，有条理喊两句让出通道、不瞎喊爆炸，就能免掉好多踩踏和烫伤。", advice: ["在食堂遇火情别乱喊“爆炸”，喊“别围观让出通道往外走”", "已经离厅后绝不为桌上手机饭盘折返"], keyActions: ["吼停冷水", "疏通抢险过道", "拦着不回端盘"] },
        helper_partial: { grade: "B", outcome: "warning", badge: "帮了一半", title: "保护好了眼前朋友，忘了顺口确认保卫报警", summary: "劝住了朋友别往回端盘子，但前面略慌乱或者自己退出来后没确认有没有专业联系上。", review: "走出大门随口问一下有没有打 119/保卫电话，多确认一嘴就能避免大家都以为别人报过了。", advice: ["撤出来后确认是否已明确打通应急电话"], keyActions: ["确认有人报险", "绝不返场拿饭"] },
        helper_failed: { grade: "C", outcome: "danger", badge: "乱了秩序", title: "乱喊引发混乱或陪着回去端饭", summary: "找水、高喊爆炸惊动端热汤的人群，或者带着同学为了盘子又钻进烟区。", review: "一顿饭再贵也就十几块钱，进去吸两口油烟毒气完全划不来。", advice: ["绝不在拥挤餐厅里散播没边际的爆炸谣言", "出门就安心等专业清查通知"], keyActions: ["不乱喊惊慌", "不回厅拿饭盘"] }
      },
      observerIntelFields: [
        { id: "source", label: "资料来源", value: "食堂安全疏散消防记录", tone: "neutral" },
        { id: "type", label: "涉及场景", value: "消防安全 · 油锅火灾", tone: "danger" },
        { id: "goal", label: "复盘重点", value: "找出错误动作与防复燃要点", tone: "safe" }
      ],
      observerStage1: {
        title: "第一步 · 挑出让局面更危险的举动",
        instruction: "看下面的发生经过，点出 3 处最容易把油锅小火变成恶性受伤事故的错误行为：",
        logs: [
          { id: "ol1", time: "12:05", speaker: "窗口记录", text: "帮工看见火蹿得高，喊旁边拿一盆自来水倒进热油锅里降降温。", isRedFlag: true, reason: "向高温热油泼水会导致剧烈蒸汽爆溅，将火焰瞬间喷向整个窗口前。" },
          { id: "ol2", time: "12:06", speaker: "食堂日常", text: "正值午饭时间，相邻窗口还有一队同学在打豆浆。", isRedFlag: false, reason: "正常的用餐背景人数，关键在于如何有序让开。" },
          { id: "ol3", time: "12:06", speaker: "监控画面", text: "七八个拿着餐盘的同学堵在起火窗口正前方举着手机不停录视频。", isRedFlag: true, reason: "一方面近距离面临油火烫伤，另一方面彻底阻断员工递灭火器材的通道。" },
          { id: "ol4", time: "12:07", speaker: "后厨工具", text: "灶台边上墙挂着一只灭火毯和一口带柄的厚实金属大锅盖。", isRedFlag: false, reason: "合规有效的隔绝氧气灭火工具。" },
          { id: "ol5", time: "12:08", speaker: "现场对话", text: "才压住火一分钟，旁边有人建议揭开锅盖一角瞧瞧彻底灭了没有，好快点恢复炒菜。", isRedFlag: true, reason: "高温热油碰到重回锅里的氧气会再次轰然复燃，而且烟道里往往还有余温隐患。" }
        ]
      },
      observerStage2: {
        title: "第二步 · 选出最对路的救火步骤",
        instruction: "油锅烧出明火后，哪一套动作链最科学安全？",
        nodes: [
          { id: "on1", label: "先关燃气阀门 → 从侧面拿锅盖或灭火毯盖严 → 疏通门口不围观 → 冷却查烟道", desc: "断了气源、闷掉氧气、人在安全处，防住了崩炸也防住二次复燃。", isBest: true, feedback: "全部正中要害。顺序一点不能反，关火盖盖之后耐住性子等冷透最稳。" },
          { id: "on2", label: "不先断燃气，拿着干粉灭火器近距离直接朝翻滚油锅里猛喷", desc: "高压气流一冲很容易把滚油吹得满灶台都是。", isBest: false, feedback: "盖死氧气比高压直喷稳当得多，更不易将热油吹散。" },
          { id: "on3", label: "端盆冷水闭着眼从远处一泼了之", desc: "极高的爆燃烫伤风险。", isBest: false, feedback: "不管远近，对热油锅泼水全是危险错误操作。" }
        ]
      },
      observerStage3: {
        title: "第三步 · 食堂油锅火情稳妥处理要做到哪 4 项",
        instruction: "无论作为帮手还是目击学生，以下哪 4 项最该遵守？",
        options: [
          { id: "or1", text: "严防任何人端水泼油，先断气源再盖金属锅盖或灭火毯", required: true, feedback: "直接阻断最危险的泼水蒸汽爆燃事故。" },
          { id: "or2", text: "灭火毯盖下去之后至少冷却足够时间，绝不好奇提前揭角", required: true, feedback: "隔绝空气必须等锅里油温降下来才不会重新复燃。" },
          { id: "or3", text: "在场同学迅速退开大门并保持过道空着，绝不凑窗口围拍", required: true, feedback: "给拿灭火器的工作人员和后续消防腾出通畅空间。" },
          { id: "or4", text: "明确告知主管和保卫处需排查油烟罩与管道温度后再开火", required: true, feedback: "防止排烟管夹层陈年油垢悄无声息复燃。" },
          { id: "or5", text: "看见同学没站稳直接大吼一声“煤气罐要爆啦快逃命”", required: false, feedback: "食堂人多而且端着汤饭，散布恐慌性错消息极易导致推挤踩踏烫伤。" },
          { id: "or6", text: "看没火了就把手里刚买的一碗冷水倒进锅里帮着加速降温", required: false, feedback: "哪怕刚熄火，油面依然高达两百度以上，倒水下去照样炸油花伤人。" }
        ]
      },
      observerEndings: {
        observer_excellent: { grade: "S", outcome: "safe", badge: "复盘到位", title: "牢记了油锅火的三个关键禁忌", summary: "你认清了热油泼水、围观堵路和过早掀盖三大致命坑，也记住了先断气盖闷、后查烟道温度的规律。", review: "不只在食堂，以后自己在租住房做菜碰到锅里蹿火一样这么处理，稳得住。", advice: ["永远别往滚烫着火油锅泼水，灭火后也别图冷得快往锅里倒水", "有盖盖死、没盖找湿透拧干的大抹布盖或者拉灭火毯"], keyActions: ["死守不泼水", "断气盖严", "等冷透再掀", "让出救火道"] },
        observer_good: { grade: "A", outcome: "safe", badge: "完成复盘", title: "掌握了餐饮油锅起火的基本应对原则", summary: "记住油火禁水、用锅盖或灭火毯焖灭、人不围观挡道和排查排烟道温度这几条核心。", review: "吃饭时多退两步让路给工作人员，本身就是在帮很大的忙。", advice: ["起过火的档口未经降温排查别催促恢复出餐"], keyActions: ["忌泼水", "让开渠道", "查余温复燃"] }
      }
    }),

    "fire-ebike-battery-smoke-005": makeRichCase({
      duration: "3 分钟", difficulty: 3, intelTitle: "车棚现场情况", intelBadge: "电池冒烟", actorName: "高同学", actorRole: "正在充电车主", expInitMeter: 40,
      intelFields: [
        { id: "location", label: "位置", value: "宿舍区室外电动车集中充电棚", tone: "danger" },
        { id: "smoke", label: "电池异常", value: "待查看（冒浓白烟伴随嘶嘶响声）", tone: "muted", lockedUntilClue: "bc1" },
        { id: "switch", label: "急停开关", value: "待查看（棚外立柱红色急停按钮）", tone: "muted", lockedUntilClue: "bc2" },
        { id: "wind", label: "安全避让", value: "待查看（站在顺风还是上风方向）", tone: "muted", lockedUntilClue: "bc3" },
        { id: "contact", label: "求助电话", value: "119 / 保卫处(八里台23508962·津南85358962)", tone: "safe" }
      ],
      expAct1: {
        lines: [
          { speaker: "充电棚现场", text: "晚上八点你下楼充电，突然听到棚里中间一辆电瓶车底下发出刺耳的嘶嘶声，紧接着浓白烟一股接一股直冒。", kind: "alert" },
          { speaker: "高同学", text: "天啊那是我的车！新买的，我赶紧冲进去拔了插头推到空地上去免得烧连累别人！", kind: "other" },
          { speaker: "路边同学", text: "这烟味道好呛人啊，棚里面是不是有总电源开关？先别往烟堆里跑！", kind: "other" }
        ],
        prompt: "电池正嘶嘶喷白烟，旁边高同学举着衣袖就要冲进浓烟堆里推车，你当场怎么反应？",
        choices: [
          { id: "b1_stop", text: "拉住他别冲进棚：“马上往后站到没烟那头去，外柱上有总开关！”", tag: "拉住往后退", riskDelta: -12, isOptimal: true, feedback: "幸好抓住他肩膀拉住了，俩人赶紧往开阔空气清亮的上风口退开几米。", next: "act2_clue" },
          { id: "b1_hesitate", text: "边看他犹豫着往前凑了两步，心里也拿不准还来不来得及拔他那根插头", tag: "半信半疑跟着凑", riskDelta: 12, feedback: "刚凑到车棚口，那股辣眼睛的白烟一下呛得两人睁不开眼、连退三步。", next: "act2_clue" },
          { id: "b1_help_push", text: "听他说会连累一排车，想着搭把手一块冲进去帮忙抬着往空地挪", tag: "帮忙往里推车", riskDelta: 24, feedback: "才靠近不到三米，电池外壳忽然啪地鼓炸出一串火星，两人慌忙扭头往外跑。", next: "act1_relaxed" }
        ],
        relaxedBranch: {
          lines: [{ speaker: "现场情况", text: "电池发出连续爆裂响声，火苗已经舔上车座底板，毒烟呛鼻根本靠近不了。", kind: "alert" }],
          prompt: "里面根本进不去了，必须立刻摸清外围怎么处置：",
          choices: [
            { id: "br_check", text: "迅速再往后撤远点，找棚外立柱急停按钮并看风向", tag: "远退查外开关", riskDelta: -6, isOptimal: true, feedback: "先保住人身和呼吸不受伤，在棚外安全区找准操作办法。", next: "act2_clue" },
            { id: "br_water", text: "看到旁边草坪浇花水管，想拎过来朝那辆冒烟的电池喷过去", tag: "找浇花水管喷", riskDelta: 22, feedback: "家用细水管根本浇不透密闭锂电池芯，人凑上去正迎着射流喷火方向。", next: "act2_clue" },
            { id: "br_stay", text: "就站在车棚出口正边上盯着里面看烧没烧到自己那辆", tag: "站棚口近看", riskDelta: 18, feedback: "一阵带着恶臭的顺风烟直接扑过来，呛得咳嗽不止。", next: "act2_clue" }
          ]
        }
      },
      expAct2Clues: {
        title: "车棚外必须立刻看清这三点",
        prompt: "退开之后别干站着，点击确认下面几项关键信息（至少查 2 处）：",
        lines: [{ speaker: "现场情况", text: "电动车热失控爆燃只在一瞬，棚外做好隔离和断电最有效。", kind: "system" }],
        clues: [
          { id: "bc1", icon: "01", title: "热失控电池喷烟特征", summary: "了解嘶嘶白烟意味着什么", verifyDetail: "鼓包配嘶嘶白烟说明内部正剧烈热失控，十来秒内随时可能像焊枪一样朝外猛喷火焰和有毒烟雾。", riskDelta: -10, intelKey: "smoke", intelValue: "随时射流喷火加释放毒烟" },
          { id: "bc2", icon: "02", title: "棚外柱上的总电源开关", summary: "不进棚断电的地方在哪", verifyDetail: "正规充电棚入口外侧立柱都装着红色蘑菇急停按钮，手不进棚直接拍断整片充电区总电。", riskDelta: -10, intelKey: "switch", intelValue: "外侧红按钮可切断总电" },
          { id: "bc3", icon: "03", title: "看风吹向哪里撤离", summary: "站在棚哪侧才不会被烟熏", verifyDetail: "带着刺激性的氟化氢烟气顺风漂，退到上风口 15 米开外才能既呼吸干净空气又躲开火溅。", riskDelta: -8, intelKey: "wind", intelValue: "站上风向至少 15 米外" }
        ]
      },
      expAct2: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "棚内声音", text: "嘭的一声闷响，电池侧面彻底喷出一道半米长白火舌！车棚旁边路上正好有几个骑车同学想经过。", kind: "alert" }],
        prompt: "车棚里面喷火了，旁边路上还有骑车同学毫不知情往这骑，你怎么做？",
        choices: [
          { id: "b2_alarm", text: "人退在上风 15 米外顺手拍断棚外总闸，摆手喊住路人绕远，马上拨 119 和保卫处", tag: "拍急停喊人并报警", riskDelta: -18, isOptimal: true, feedback: "总闸当场切断，过路的几位同学立刻拐弯绕行，消防和巡逻保卫也第一时间接单赶来。", next: "act3_final" },
          { id: "b2_far_watch", text: "拉着朋友退得远远地看着火势，拍段小视频想发朋友圈问一下大家谁报了警没有", tag: "光看没人打报警", riskDelta: 12, feedback: "周围大家都在拍或者张望以为别人早报了，白白多烧了近两分钟才有人打通 119。", next: "act3_final" },
          { id: "b2_tool", text: "看着隔壁车要遭殃了，抓起共享单车上的东西想进棚去硬把隔壁没烧的车拉开", tag: "冒险进棚救隔壁车", riskDelta: 34, feedback: "刚跑到第三排车旁边，高热的射流爆火伴着毒烟迎面扑来，衣服烧着、手臂灼伤！", next: "danger_incident" }
        ]
      },
      expAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "高同学", text: "火势被赶来的保安和消防高压水枪压下不冒火苗了……保卫老师问能不能先过去瞧一眼车号和驾照在不在车筐里。", kind: "other" }],
        prompt: "表面火看着刚消停，接下来收尾要注意什么？",
        choices: [
          { id: "b3_wait_cool", text: "提醒自己和车主别靠近车架，清空入口乱停单车接应消防继续降温排查防复燃", tag: "清路等彻底冷却", riskDelta: -16, isOptimal: true, feedback: "锂电池果然十几分钟后还滋滋冒了一股白气，多亏消防水枪持续降温才彻底稳住没出人伤。", next: "safe_perfect" },
          { id: "b3_ignore", text: "看着没明火了各自散去，没提醒旁边围过来的同学别靠过去", tag: "不管后续人群", riskDelta: 8, feedback: "过会儿几名路过的同学凑到烤黑的电池旁近看，突然冒出的余热吓了一跳。", next: "warning_delayed" },
          { id: "b3_approach", text: "见消防收了第一波水，想着没事了凑进棚去摸一摸车主篮子里的东西完没完好", tag: "明火刚灭凑近摸", riskDelta: 30, feedback: "电芯内部热量根本没散，刚靠到一米边上突然二次复燃轰响起来。", next: "danger_incident" }
        ]
      },
      expEndings: {
        safe_perfect: { grade: "S", outcome: "safe", badge: "保命优先", title: "拉住冲动车主，外断总闸守到彻底降温", summary: "没跟着盲目冲进棚推车，利用棚外急停总开关安全断电、站在上风远距拦截路人，还清理路口配合消防继续降温防复燃。", review: "锂电池起火有两大特点：从冒白烟到射流喷火可能只要十秒；表面灭了以后隔十分钟照样能二次轰燃。", advice: ["车棚外看见充电车喷白烟嘶嘶响：别去拔车上插头、别去挪车", "迅速找棚外柱上红色急停断总电，退到上风 15 米外", "清理周围通行口迎消防，没经消防彻底降温前不准靠近"], keyActions: ["不进棚不推车", "外柱按急停断电", "站上风 15 米外", "防复燃不靠近"] },
        warning_delayed: { grade: "B", outcome: "warning", badge: "警戒漏半拍", title: "自己没凑进险境，但报警和防复燃提示略慢", summary: "你守住了不亲自去推车的底线，不过前面在门口凑了太近、晚打了 119，或者熄火后忘提醒路人远离。", review: "报警不要猜“旁边这么多人肯定打了吧”，自己拨过去一分钟就能保住一排车。", advice: ["遇险自己顺手打通 119 与保卫电话，多报一个不嫌多", "提醒围观的别靠近刚扑灭的锂电池"], keyActions: ["自己主动报警", "提醒防复燃"] },
        danger_incident: { grade: "C", outcome: "danger", badge: "遭遇灼伤", title: "近身推车或明火刚灭去取物，遇上爆燃复燃", summary: "想在最后几秒冲进去救车、拿筐里的证件，或者扑灭刚停就贴过去看，撞上射流火焰和余毒烟。", review: "电池一旦热失控，这辆车就已经保不住了，别拿活生生的人去换几千块钱车子。", advice: ["无论是不是自己的新车，冒白烟立刻撒手退远", "锂电池火必须经消防水柱长期浇透彻底冷却才算结束"], keyActions: ["舍车保人", "等专业彻底降温"] }
      },
      helperIntelFields: [
        { id: "mood", label: "车主心态", value: "眼看新买电动车冒白烟，硬要冲进去拔线推出来", tone: "danger" },
        { id: "risk", label: "最大威胁", value: "进棚十秒内可能爆喷火舌加毒气", tone: "danger" },
        { id: "verify", label: "安全替代", value: "待带他撤到上风找外侧急停按钮", tone: "muted", lockedUntilClue: "bhc1" },
        { id: "support", label: "应急处置", value: "棚外红色按钮 + 119 + 路口清理接车", tone: "safe" }
      ],
      helperAct1: {
        lines: [{ speaker: "高同学", text: "让开让开，那是我新买的电瓶车，我要进去拔下来推空地去，别等会烧着边上好几排车！", kind: "other" }],
        prompt: "高同学急红了眼要往浓白烟里钻，你当面第一动作和第一句话怎么做？",
        choices: [
          { id: "bh1_grab", text: "死拉住胳膊拽回上风外侧：“进不得，十秒就喷火！外柱上有总开关！”", tag: "拽住指外柱总开关", riskDelta: 26, isOptimal: true, feedback: "被你用力一拽加一句“外柱有总开关”，他脚猛一刹车停了下来。", next: "act2_clue" },
          { id: "bh1_agree", text: "“那你捂紧衣领快去快回，我站在外边帮你在车棚边盯着看着点！”", tag: "放他进去自己外边看", riskDelta: -26, feedback: "眼看他跨进去没两步，嘶嘶白烟一下变成了刺眼白光吓得他摔倒往外爬。", next: "act2_clue" },
          { id: "bh1_water", text: "“别推了太重！我顺手提一桶水跟着你一块泼下去压压白烟！”", tag: "想提水陪他冲进去", riskDelta: -30, feedback: "拎小桶水进浓烟堆面对热失控电池不仅压不住火，两个人一起被火舌毒烟罩住。", next: "act2_clue" }
        ]
      },
      helperAct2Clues: {
        title: "带着吓懵的车主迅速做对三件事",
        prompt: "一边安抚住车主，一边核对并做好三项安全动作（至少查 2 项）：",
        lines: [{ speaker: "现场情况", text: "你拉着高同学站稳后，棚里的白烟已经越涌越大了。", kind: "system" }],
        clues: [
          { id: "bhc1", icon: "01", title: "找准逆风向拉开距离", summary: "站在不被烟气吹过来的那头", verifyDetail: "带着他大步挪到上风 15 米外开阔空地，彻底避开刺鼻剧毒氟化氢烟气。", riskDelta: 12, intelKey: "verify", intelValue: "车主安全站到上风 15 米外" },
          { id: "bhc2", icon: "02", title: "在棚外拍断红色总急停", summary: "代替进棚逐个拔充电器插头", verifyDetail: "直接在立柱外面拍下红色蘑菇按钮，瞬间切断全棚充电电源。", riskDelta: 12, intelKey: "risk", intelValue: "外柱急停安全断掉全棚电" },
          { id: "bhc3", icon: "03", title: "路口招手拦下不知情同学", summary: "别让人靠近或停下来掏手机看", verifyDetail: "两人一块守住路口两端喊路过同学绕道，没人误进烟范围里。", riskDelta: 10, intelKey: "mood", intelValue: "车主镇定下来一块做警戒" }
        ]
      },
      helperAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "高同学", text: "总电算切断了，旁边路人也拦在十来米外，119 电话接通没？消防车从哪个门进最快？", kind: "other" }],
        prompt: "消防车正在赶来的两三分钟内，最后怎么配合把收尾做好？",
        choices: [
          { id: "bh3_guide", text: "119 和保卫说清棚号与锂电池爆燃，顺手搬开路口乱停单车派人挥手引路", tag: "说清位置并清路引车", riskDelta: 20, isOptimal: true, feedback: "路口提前清出一条道，重型水罐消防车一分钟没卡直冲到棚前高压降温灭了火。", next: "helper_perfect" },
          { id: "bh3_wait", text: "就站原地拍着高同学肩膀安抚别太难过，等消防员进大门口自己找过来", tag: "只在原处安抚等救援", riskDelta: -8, feedback: "校内宿舍区岔路拐角多，消防车多绕了将近一分钟才摸到这个充电机棚。", next: "helper_partial" },
          { id: "bh3_close", text: "听见声音好像小下去了，同意高同学跑回去十米内拿回挂在车筐的证件袋", tag: "放他回去摸证件", riskDelta: -28, feedback: "高同学才跑回三步远，电池二次喷火焰一下撩到胳膊吓得连滚带爬退回。", next: "helper_failed" }
        ]
      },
      helperEndings: {
        helper_perfect: { grade: "S", outcome: "safe", badge: "救人没含糊", title: "死拽回冲动车主，外断总闸清路迎消防", summary: "你先抢拉回来不让他进棚挪车，随后果断用棚外急停键代替涉险入内，还主动挪开挡道单车在路口接消防车进校。", review: "帮人不是陪人犯傻冒进，而是用更安全管用的外部措施替他保住命，再守好通道到救护到场。", advice: ["记一下自己宿舍楼附近车棚的总电源急停开关位置", "拨过 119 记得派人站在最近主交叉路口迎一下"], keyActions: ["拉住不让进棚", "拍外急停断电", "清路引导消防车"] },
        helper_partial: { grade: "B", outcome: "warning", badge: "救下人但慢了一拍", title: "安全把车主拽住了，可惜漏了引路迎车", summary: "至少保住了朋友没被烧伤，不过车棚岔路较多没主动挪开障碍和安排主路迎车，多耗了一分钟救火时间。", review: "大校园内最后两百米的带路清障往往能帮隔壁那十几辆车多抢回生机。", advice: ["校园报警同时一定要有人去路口接车引道"], keyActions: ["留人路口引导", "守住安全距离"] },
        helper_failed: { grade: "C", outcome: "danger", badge: "差点赔上两个人", title: "纵容进棚推车或心软放回去拿证件", summary: "没明白热失控电池有多容易复燃炸喷，放手让朋友进棚或者自己提水桶陪着进去，导致迎面涉险。", review: "热失控冒白烟期间，“就回去抓个包抓证件”是最不能心软答应的一句请求。", advice: ["不陪任何人往冒白烟车棚里冲", "未彻底消防冷却绝不放人靠近"], keyActions: ["绝不心软放人回", "留给消防冷却"] }
      },
      observerIntelFields: [
        { id: "source", label: "资料来源", value: "电动车集中棚隐患通报", tone: "neutral" },
        { id: "type", label: "涉及场景", value: "消防安全 · 锂电池冒烟", tone: "danger" },
        { id: "goal", label: "复盘重点", value: "认准临爆时刻与禁止行为", tone: "safe" }
      ],
      observerStage1: {
        title: "第一步 · 挑出导致伤亡的危险细节",
        instruction: "根据当晚记录，点选 3 处极易直接致伤或致爆的高危时刻与动作：",
        logs: [
          { id: "bl1", time: "20:15", speaker: "车棚状态", text: "充电电动车电池包鼓胀发出急促嘶嘶声，猛往外喷浓白烟。", isRedFlag: true, reason: "热失控临界状态，十几秒内随时会爆燃并喷出百摄氏度射流火与毒烟。" },
          { id: "bl2", time: "20:16", speaker: "当事人回忆", text: "车主急着低头弯腰靠近车棚，想把电瓶车独自往外推到空地。", isRedFlag: true, reason: "近距离推车最容易正迎面撞上喷火和吸进剧毒烟雾。" },
          { id: "bl3", time: "20:16", speaker: "气象记录", text: "当晚气温 15°C，充电区搭建在独立露天广场边上。", isRedFlag: false, reason: "正规的室外露天条件，对散热散烟有利，不算错因。" },
          { id: "bl4", time: "20:17", speaker: "监控画面", text: "旁边几个路过同学停在棚口围拍，还有人掏钥匙想帮忙撬电池外壳查看。", isRedFlag: true, reason: "贴在棚口围观极危险，拿工具擅自拆撬鼓包电池会当场诱发爆炸。" },
          { id: "bl5", time: "20:18", speaker: "设施描述", text: "棚外三米远的立柱上有无需进棚就可以拍断电的总电源急停按键。", isRedFlag: false, reason: "现成安全设计，恰恰可以用来安全断电。" }
        ]
      },
      observerStage2: {
        title: "第二步 · 选出保命的第一动作顺序",
        instruction: "碰到集中棚里正在充电的车猛冒白烟，排第一优先级做哪组事？",
        nodes: [
          { id: "bn1", label: "马上拽着身边所有人往逆风方向撤 15 米开外 → 棚外按急停 → 打 119", desc: "先保障现场所有人离火柱与毒烟远远的，外部一键断电再等消防。", isBest: true, feedback: "顺序非常准确。不靠近冒烟车辆是保命核心，棚外断电安全可靠。" },
          { id: "bn2", label: "喊楼上找管理员拿备用车锁钥匙，先争取把旁边十辆未烧车全推走", desc: "时间根本不够，而且一堆人贴进火源旁边极容易被炸伤。", isBest: false, feedback: "热失控几十秒就能波及大片，绝不能为保旁边车辆拿一堆人的命冒风险。" },
          { id: "bn3", label: "憋一口气捂鼻子跑进去挨个把每个车位的充电器线拔干净", desc: "烟雾呛人、热辐射高，极易被射流火直接逼困在内。", isBest: false, feedback: "棚外早就留好了急停开关，毫无必要冲进去逐个拔小插头。" }
        ]
      },
      observerStage3: {
        title: "第三步 · 面对锂电池冒烟，哪 4 项必须做好",
        instruction: "应对电动车棚内电池热失控，下面哪 4 条措施才是正路？",
        options: [
          { id: "br1", text: "立刻喊人退到上风 15 米开外，不让同学停在棚边拍照", required: true, feedback: "躲开射流火焰、碎裂弹射物以及刺激毒烟。" },
          { id: "br2", text: "在棚外安全区拍下急停总电源按钮，切断整个充电回路", required: true, feedback: "不用冒险冲进棚内，一步解决断电。" },
          { id: "br3", text: "拨打 119 和保卫处时明确报出“哪个充电机棚、锂电池冒烟喷火”", required: true, feedback: "提醒消防带足专业强冷却设备来防止复燃。" },
          { id: "br4", text: "顺手清理棚口乱停挡路的共享单车，派人在主路口挥手迎消防车", required: true, feedback: "防着消防车卡在校园最后两百米慢路上。" },
          { id: "br5", text: "拿来宿舍小脸盆接两盆水泼，或者试着把电池拆下来拎进水池泡", required: false, feedback: "近距离拆拎必然遇险，小盆冷水压不住电芯热失控而且还可能加剧产气爆裂。" },
          { id: "br6", text: "看明火没有了就马上让车主进去摸一摸车壳看保住多少", required: false, feedback: "电芯内部没彻底降温随时都会再次猛烧，没等消防验收凉透严禁入内。" }
        ]
      },
      observerEndings: {
        observer_excellent: { grade: "S", outcome: "safe", badge: "复盘到位", title: "彻底摸清了热失控电池的自保与避险逻辑", summary: "你识别了喷烟临爆前兆、禁止近推禁止拆解、棚外拍急停及路口清障迎消防车全套办法。", review: "看见电动车冒烟嘶嘶响只有一句话：撒手跑远、拍外总闸、打 119，车没了可以再挣。", advice: ["永远把车停放在室外合规集中充电棚里充", "坚决抵制拆电池拎进楼道或宿舍里充电"], keyActions: ["退上风 15 米", "按棚外总开关", "清路接消防车"] },
        observer_good: { grade: "A", outcome: "safe", badge: "完成复盘", title: "记住电动车冒烟不靠近的核心底线", summary: "今后校园遇到同样状况时，记得第一反应拽人退远、找外边总急停开关并直打 119。", review: "保命比保住那几千块的电瓶车划算得多。", advice: ["不往室内和楼道拎任何电动车电瓶"], keyActions: ["远离毒烟", "绝不进棚推车", "立刻报火警"] }
      }
    }),

    "traffic-ebike-charge-001": makeRichCase({
      duration: "3 分钟", difficulty: 2, intelTitle: "楼侧充电情况", intelBadge: "飞线停放", actorName: "大宇", actorRole: "想甩线图省事的车主", expInitMeter: 30,
      intelFields: [
        { id: "location", label: "停放位置", value: "宿舍楼门侧边的人行路与安全口旁", tone: "warn" },
        { id: "wire", label: "充电方式", value: "待查看（二楼窗外垂下来的家用插排）", tone: "muted", lockedUntilClue: "tc1" },
        { id: "weather", label: "环境情况", value: "待查看（雨后路面与行人通道）", tone: "muted", lockedUntilClue: "tc2" },
        { id: "rule", label: "校规规定", value: "待查看（校园集中充电规定）", tone: "muted", lockedUntilClue: "tc3" },
        { id: "contact", label: "正规设施", value: "室外智能棚 / 保卫处(23508962·85358962)", tone: "safe" }
      ],
      expAct1: {
        lines: [
          { speaker: "同学大宇", text: "集中充电棚要绕两栋楼走三百多米，我就剩最后一格电了，从二楼宿舍窗甩根插排下来充一小时，吃完晚饭回来立马拔掉。", kind: "other" },
          { speaker: "宿舍楼外", text: "那根橙色长拖线板晃晃悠悠从二楼垂到一楼楼门口必经人行路上，傍晚刚落过一阵小雨，地上水泥还有几块积水。", kind: "system" },
          { speaker: "同学大宇", text: "我手里正好有个干塑料袋，待会一裹应该淋不进水吧？", kind: "other" }
        ],
        prompt: "面对“就充一小时图省事”的二楼飞线，你先打算怎么选？",
        choices: [
          { id: "t1_refuse", text: "嫌远也得走过去，哪怕多花三分钟还是自己推去集中车棚", tag: "推去集中车棚", riskDelta: -10, isOptimal: true, feedback: "你自己没跟着拉线，不过看到大宇还蹲在车旁边找塑料袋包插头，准备上去劝他看清隐患。", next: "act2_clue" },
          { id: "t1_hesitate", text: "觉得雨后拉电线有点玄乎，蹲下来摸看接头处干不干再拿主意", tag: "先蹲下查一查", riskDelta: 10, feedback: "弯腰凑近看清，插排屁股刚好搁在带水渍的台阶边，外壳已经潮乎乎的。", next: "act2_clue" },
          { id: "t1_doit", text: "随手摸个干塑料袋给插排包上两层，“包严实防雨，回来早点拔没事”", tag: "套袋凑合防雨", riskDelta: 24, feedback: "刚走出去不到五十米，后面骑车回寝室的一个同学差点被那根跨路的黑线连车带人绊倒。", next: "act1_relaxed" }
        ],
        relaxedBranch: {
          lines: [{ speaker: "路过同学", text: "谁甩这么黑一根线横在楼门口啊差点把我摔了！而且这塑料袋里头怎么冒热气啊？", kind: "alert" }],
          prompt: "电线绊着人了且袋里闷热冒热气，当下赶紧怎么处理？",
          choices: [
            { id: "tr_check", text: "赶快折返回去喊住动作，先摸清插排闷热、漏电与堵路风险", tag: "回头看清隐患", riskDelta: -6, isOptimal: true, feedback: "赶紧收住不再继续充，把眼下几个隐藏麻烦弄明白。", next: "act2_clue" },
            { id: "tr_leave", text: "装作不是自己扯的先躲去食堂吃饭，心想二十来分钟应该顶得住", tag: "装不知先吃去", riskDelta: 22, feedback: "没走几步，插排接头进了潮气啪一声把二楼整间寝室跳闸弄黑了。", next: "act2_clue" },
            { id: "tr_tight", text: "回头把半空中的电线扯高拉紧架到树杈上，插着继续往食堂走", tag: "扯高架着继续充", riskDelta: 18, feedback: "硬拽绷紧把本来有点松的插孔扯开缝，接触点噼啪发起了热。", next: "act2_clue" }
          ]
        }
      },
      expAct2Clues: {
        title: "看看二楼飞线充这三处实情",
        prompt: "点击查看现场几处风险（至少核查 2 项）：",
        lines: [{ speaker: "现场情况", text: "很多人都觉得飞线“只充一小时套个塑料袋”，其实问题藏在这几处。", kind: "system" }],
        clues: [
          { id: "tc1", icon: "01", title: "套塑料袋防雨的真情况", summary: "看家用排插防水和散热条件", verifyDetail: "家用排插压根没有户外防水密封圈；套塑料袋反倒把发热全部闷在袋里，雨夜极易短路烫化着火。", riskDelta: -8, intelKey: "wire", intelValue: "家用线既不防水又被塑料袋闷热" },
          { id: "tc2", icon: "02", title: "电线位置和车辆摆在哪", summary: "看楼门口人流与疏散通道", verifyDetail: "电线拦腰横着人行路，夜晚骑车走路看不见很容易摔伤；电瓶车紧贴唯一楼门停着，一起火直接堵死全楼出路。", riskDelta: -10, intelKey: "weather", intelValue: "绊伤夜归同学加封死单元口" },
          { id: "tc3", icon: "03", title: "智能棚里的保护装置", summary: "看规范充电棚和家用排插区别", verifyDetail: "校内集中充电桩自带充满自动断电和漏电保护，家用普通排插只要充电器出点故障，会整宿不停通电过充。", riskDelta: -8, intelKey: "rule", intelValue: "缺少充满自停和漏电保护" }
        ]
      },
      expAct2: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "同学大宇", text: "好吧好吧这湿地面确实看着吓人，我收线就是。不过刚才路过那边集中棚好像快停满了，要不先别停棚里？", kind: "other" }],
        prompt: "眼看近处的车棚插座挺满，天气又阴沉沉的，接下来怎么安顿车辆？",
        choices: [
          { id: "t2_park", text: "多走两步去找校内下一个规范充电点位，或者停进合法车位等有空位再充", tag: "换下个正规点", riskDelta: -18, isOptimal: true, feedback: "拐个弯到前面宿舍区旁边的智能棚刚好有两个空位，带雨棚有自动断电，踏实了。", next: "act3_final" },
          { id: "t2_wait_wire", text: "先推去路边便利店旁停着，问老板能不能借个窗口延长线临时充一会儿", tag: "找旁边底商借线", riskDelta: 18, feedback: "只要还是私自扯出去的普通延长线，照样缺过载自停保护，风吹雨打一样危险。", next: "act3_final" },
          { id: "t2_stairs", text: "既然雨水潮且外边满位，把电瓶拆下来直接拎进宿舍卫生间或楼梯口充", tag: "拆进楼里面充", riskDelta: 30, feedback: "电池刚抱进楼梯间充上电不到半小时就热失控冒烟，浓烟顺着楼道直灌上二三楼，酿成严重火险！", next: "danger_incident" }
        ]
      },
      expAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "宿舍路边", text: "你自己把车规范停进了充电棚，回来路上却看见对面楼又有根没见主的飞线正挨着雨后水坑往下滴水。", kind: "system" }],
        prompt: "路上碰上别人留下的淋雨湿电线，最后怎么收尾合适？",
        choices: [
          { id: "t3_report", text: "不拿手去碰湿线防触电，拍张清楚位置照通过隐患上报或保卫处电话反馈", tag: "不碰湿线直接报", riskDelta: -16, isOptimal: true, feedback: "保安几分钟赶到通知了楼上宿舍断总闸再收走电线，没伤到过路人也没留着漏电隐患。", next: "safe_perfect" },
          { id: "t3_ignore", text: "心想自己规规矩矩停了棚里就行，别人的湿线懒得费心多事直接上楼", tag: "独善其身直接上楼", riskDelta: 4, feedback: "你是规矩停好了，只是对面楼外那根湿漉漉的插排还在水洼边滋滋通电过了一整夜。", next: "safe_stopped" },
          { id: "t3_pull_wet", text: "看这线在积水旁边太危险，快步走过去顺手抓起那根湿线给人家拔掉", tag: "雨里徒手抓湿线", riskDelta: 32, feedback: "外面塑料破了一角还浸着雨水，未确认断电前用手直接一拽差点触电麻倒。", next: "danger_incident" }
        ]
      },
      expEndings: {
        safe_perfect: { grade: "S", outcome: "safe", badge: "顾己顾人", title: "自己停进安全棚，看见湿线没碰只拍照上报", summary: "宁可绕几步也没贪方便从窗户扔线，没把电瓶拆进楼道里，路上遇着别人留下的湿电线也先护住不触电再拍照报保卫处。", review: "飞线图省走两百米，其实省掉了过载断电保护、添了绊人摔伤与堵门烧楼三条危险。", advice: ["人多走几百步停室外集中智能充电棚，绝不把电池拆进楼里", "雨天地上看到陌生带水电线不伸手抓，先报保卫处断电处理"], keyActions: ["去正规车棚", "电瓶不进楼道", "湿线勿触直接报"] },
        safe_stopped: { grade: "A", outcome: "safe", badge: "管好自己", title: "管住了自己的车，别人留下的隐患可以顺手报一下", summary: "自己躲开了飞线和电瓶入楼的大错，不过中间稍微犹豫，或见到路边别人遗留湿电线没多动手指拍个上报。", review: "在公共校园里顺手点一下隐患上报，也能帮着巡逻人员扫清看不见的暗坑。", advice: ["校园里看到飞线和乱占防火门，顺手拍照交给保卫或平台"], keyActions: ["停进正规区", "不抱电池上楼", "多留心公共隐患"] },
        danger_incident: { grade: "C", outcome: "danger", badge: "踩了高压线", title: "把电瓶拆回宿舍充，或者雨里徒手扯湿线", summary: "因为嫌麻烦拆电池抱进楼梯/宿舍充，或者下雨天直接伸手抓地上沾水的陌生线头，把自己推向起火或触电大险。", review: "电瓶只要抱进了宿舍或楼梯间，就等于把不定时喷火器摆在整栋人头顶下面。", advice: ["死守两条线：电瓶不进任何住宿楼门、地上湿透的陌生线绝不用手拽"], keyActions: ["死禁电瓶入楼", "湿电线不徒手拉"] }
      },
      helperIntelFields: [
        { id: "mood", label: "朋友想法", value: "觉得雨停了、充个一小时没事，不想绕远推车", tone: "warn" },
        { id: "risk", label: "现实危险", value: "线横穿人行道 + 水洼旁边漏电", tone: "danger" },
        { id: "verify", label: "一起核对", value: "待陪他看清插排漏保护与夜间绊倒问题", tone: "muted", lockedUntilClue: "thc1" },
        { id: "support", label: "校园设施", value: "室外智能棚 / 保卫处管理平台", tone: "safe" }
      ],
      helperAct1: {
        lines: [{ speaker: "同学大宇", text: "哥们帮忙在二楼顺着窗口把那根橙色插排给我扔下来呗？充一小时我保证准点拔！", kind: "other" }],
        prompt: "朋友在楼下喊你从二楼往外甩插排线，你作为室友怎么回应？",
        choices: [
          { id: "th1_persuade", text: "“别从窗户甩啦，我下来陪你推车去集中棚就三分钟！地面还湿呢太滑了。”", tag: "主动下楼陪他推车", riskDelta: 24, isOptimal: true, feedback: "听说你下楼陪他一起走一趟，大宇本来不好意思的懒劲儿一下退了：“行，你等我先推好。”", next: "act2_clue" },
          { id: "th1_cover", text: "“拿你真没辙，我先放下去你手脚利索插上，我在窗户这儿看着点宿管。”", tag: "顺手帮放线还望风", riskDelta: -26, feedback: "帮朋友打掩护放飞线不仅俩人一起吃通报，这湿漉漉地面随时出漏电短路！先拉住看看隐患。", next: "act2_clue" },
          { id: "th1_cold", text: "“你自私不自私啊想把全楼点着？”在窗口冲他吼了两句把窗哐当关上", tag: "关窗隔空开骂", riskDelta: -20, feedback: "大宇当场被骂恼了：“关你啥事我找隔壁宿舍拉！”得赶紧下去当面把他讲服。", next: "act2_clue" }
        ]
      },
      helperAct2Clues: {
        title: "下楼陪他当面认准这三点",
        prompt: "比起空口骂他，摆开这三件实情（至少核对 2 项）：",
        lines: [{ speaker: "现场情况", text: "你跑下楼走到大宇停车的位置，指着现场几个细节跟他比一比。", kind: "system" }],
        clues: [
          { id: "thc1", icon: "01", title: "家用插排压根不自己断电", summary: "说说正规智能桩多了什么保护", verifyDetail: "智能充电桩有充满了自动断电和漏水断电保护；楼上扔下去的排插只要充电器发疯就一直通下去。", riskDelta: 12, intelKey: "verify", intelValue: "明白家用线没自动断电" },
          { id: "thc2", icon: "02", title: "深色长线晚上在路边隐身", summary: "看一看夜黑路过行人的角度", verifyDetail: "刚落完雨天也黑，过路骑车急走的人根本看不见低空拦着一根黑电线，一钩就是一个大跟头。", riskDelta: 12, intelKey: "risk", intelValue: "看清绊倒行人加漏水风险" },
          { id: "thc3", icon: "03", title: "车紧靠门洞万一着火堵死人", summary: "指给他看旁边一二楼唯一出口", verifyDetail: "车正好顶着单元进出门洞停放，真冒烟起火，黑烟直灌楼梯间全楼上面根本下不来。", riskDelta: 10, intelKey: "mood", intelValue: "大宇完全信服同意去车棚" }
        ]
      },
      helperAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "同学大宇", text: "听你的不甩线啦！不过我看路口另一排乱停了好几辆单车挡着消防牌，咱走不走？", kind: "other" }],
        prompt: "陪着朋友收了线准备出发，接下来怎么把这趟办得最妥当？",
        choices: [
          { id: "th3_all", text: "两个人把车推进正规车棚充上，顺手拍下占消防道的乱停车辆发到校园隐患上报", tag: "送进车棚顺手报隐患", riskDelta: 20, isOptimal: true, feedback: "朋友安心接上充电了，通道乱停现象也很快有巡逻人员过来整理恢复畅通。", next: "helper_perfect" },
          { id: "th3_half", text: "听他说好不飞线，你自己先上楼回寝，没看着他真正往规范棚推过去", tag: "口头说完没跟着走", riskDelta: -6, feedback: "走回一半看着阴天下雨，大宇差点又鬼使神差想拆下电池抱回楼里充，好在门口宿管瞪了一眼挡下了。", next: "helper_partial" },
          { id: "th3_battery", text: "看快下雨怕车淋湿电路，替他想了个招：“算了你拆下电瓶拎进楼梯间避雨充吧！”", tag: "教他把电瓶拎进楼", riskDelta: -30, feedback: "电瓶拎进楼宇宿舍是所有火灾教训里最致命的那条红线，一句馊主意害全楼悬在半空。", next: "helper_failed" }
        ]
      },
      helperEndings: {
        helper_perfect: { grade: "S", outcome: "safe", badge: "陪跑到位", title: "不替哥们放哨，陪走那三百米送进安全棚", summary: "你没嫌烦也没凶人，主动陪朋友一起推去集中棚顺带反馈消防通道占道。", review: "帮人改掉偷懒坏习惯最好的方式，不是嘴上责备，是“我陪你一起走一趟”。", advice: ["绝对不帮朋友放哨望风遮盖飞线", "死叮嘱车与电瓶绝对不能进楼"], keyActions: ["陪伴送入棚", "不替违规望风", "顺手上报隐患"] },
        helper_partial: { grade: "B", outcome: "warning", badge: "帮了一半", title: "劝了不甩线，忘了盯着别把电池拎回屋", summary: "拦下了从窗口扯线的毛病，但没盯着他推去集中棚，或者前面交流太冲差点把人推去钻空子。", review: "不飞线结果反手把电池抱进楼里充，只会把危险挪进屋子里。", advice: ["一定交代清楚车、电池全进集中棚"], keyActions: ["全程陪送入棚", "叮嘱不抱进楼"] },
        helper_failed: { grade: "C", outcome: "danger", badge: "害惨朋友", title: "帮人放哨放飞线，或出主意拆电瓶进宿舍", summary: "为了够哥们义气帮忙在窗口接电望风，或者教人拆下电瓶拎进楼梯楼道里充电。", review: "真为朋友好，是在要出大事之前拉他一把，而不是跟着违章或者往宿舍抬电池。", advice: ["宁愿陪跑路去充也绝不提议电瓶进楼"], keyActions: ["严拒望风", "绝不提议入楼"] }
      },
      observerIntelFields: [
        { id: "source", label: "资料来源", value: "保卫处校园交通治理记录", tone: "neutral" },
        { id: "type", label: "涉及场景", value: "交通安全 · 电动车飞线", tone: "warn" },
        { id: "goal", label: "复盘重点", value: "分辨飞线、包袋与进楼错误", tone: "safe" }
      ],
      observerStage1: {
        title: "第一步 · 挑出飞线乱充的危险细节",
        instruction: "根据校园安全排查记录，点出 3 处让电瓶车充电变成高危隐患的异常细节：",
        logs: [
          { id: "tl1", time: "19:00", speaker: "监控画面", text: "有人从二楼宿舍阳台窗户向下拖下一长串家用普通插排线充电。", isRedFlag: true, reason: "家用拖线板既缺防水耐候层，也没法承受长期室外日晒雨淋和大功率充热。" },
          { id: "tl2", time: "19:05", speaker: "气象与地面", text: "刚下过小雨水泥地面大片湿水，电线低低拦腰跨过楼前必经便道。", isRedFlag: true, reason: "积水处漏电几率大增，夜晚路过的学生还随时可能一脚被深色线钩翻摔伤。" },
          { id: "tl3", time: "19:10", speaker: "校园日常", text: "晚自习时间临近，路边陆续有学生走回教学区。", isRedFlag: false, reason: "正常的校园路人经过状态，不算违规条件。" },
          { id: "tl4", time: "19:12", speaker: "当事人自述", text: "“怕淋雨打火花，我拿厚塑料袋给插排系死，不行干脆卸下电池回楼里充！”", isRedFlag: true, reason: "塑料袋包严实反而堵死插排散热，卸电池回宿舍充电更是致命火灾源。" },
          { id: "tl5", time: "19:15", speaker: "现场配套", text: "沿着南侧走三百多米建有一整排带顶雨棚的集中扫码智能充电车棚。", isRedFlag: false, reason: "规范可靠的硬件设施条件。" }
        ]
      },
      observerStage2: {
        title: "第二步 · 选出最安全持久的做法",
        instruction: "哪种做法最能既把电充好又保证大家零风险？",
        nodes: [
          { id: "tn1", label: "图安稳多走两步放进室外正规充电棚；遇他人湿水飞线只拍照报保卫", desc: "自己源头没隐患，路见湿线也不会冒着触电危险乱扯。", isBest: true, feedback: "两头全顾到了。正规棚加拍照不碰湿线，彻底护住自己和全楼安全。" },
          { id: "tn2", label: "自己雨夜看到陌生飞线搁水里，上去帮人家拔掉盘起来放一边", desc: "万一电线破皮且地面积水，抓上去那一刻就可能直接触电。", isBest: false, feedback: "不要在不知道楼上断没断闸的前提下，拿手直接抓地上湿答答的电线。" },
          { id: "tn3", label: "室外太潮怕伤车，改拎到自己寝室阳台通风口底下充电", desc: "依然属于电瓶进屋入户大忌，夜间充着火一样挡死门口。", isBest: false, feedback: "无论是阳台、走廊还是卫生间，居住楼内一律禁充电动车电瓶。" }
        ]
      },
      observerStage3: {
        title: "第三步 · 上报校园飞线和乱停必须做好哪 4 项",
        instruction: "发现有车在楼下甩线充电或占死消防大门时，下面哪 4 项操作最恰当？",
        options: [
          { id: "tr1", text: "写明几号楼门牌号，说明电线大概从几楼哪个朝向窗口甩出", required: true, feedback: "巡逻队员抬头一眼就能对准窗口找过去喊人断电。" },
          { id: "tr2", text: "拍清晰带着占门或雨天地面泡水的实景照片做凭据", required: true, feedback: "一眼看懂严重性，现场调度的紧迫程度更清晰。" },
          { id: "tr3", text: "保持距离不擅自去拽带水通电的线头，立刻发给保卫处值班处理", required: true, feedback: "先把你自己触电风险挡死，交由专业人员按断总电源后收拾。" },
          { id: "tr4", text: "写明有没有正在冒烟异味、有没有堵死唯一消防大门", required: true, feedback: "方便分清紧急先后顺序马上派出警力。" },
          { id: "tr5", text: "好心走过去找根木棍把线头挑起来架在门口遮雨铁皮上防浸水", required: false, feedback: "铁皮导电且没停电前乱架线反而可能摩擦破皮引发整块门楣带电。" },
          { id: "tr6", text: "先把车帮忙推到楼内电梯旁边空地上避避雨再来汇报", required: false, feedback: "电梯大厅是最不能推进电动车的严控区，一推进去更危急。" }
        ]
      },
      observerEndings: {
        observer_excellent: { grade: "S", outcome: "safe", badge: "复盘到位", title: "分清飞线、套袋、电池入楼与湿线防触电", summary: "你找出了家用线不防水、塑料袋憋热和电池进楼三大错误，也记住了地上湿线千万别徒手去拉。", review: "走那三百米去车棚只是多花三分钟，真起火或者触电，一辈子都赔不起。", advice: ["死守不飞线、车不进楼道、电池不进屋", "路上遇湿透私拉线只留远距清晰照片叫保卫处解决"], keyActions: ["往集中棚走", "电瓶不进屋", "湿线拍照莫伸手"] },
        observer_good: { grade: "A", outcome: "safe", badge: "完成复盘", title: "掌握了电瓶车安全停放与充电要领", summary: "记死智能棚自带保护断电，拒绝在楼门口甩线、塑料袋裹插排和拎电池进门。", review: "规范多停几步，整栋人夜里都能睡踏实。", advice: ["遇楼边违章甩线多用照片反馈给校园管理部门"], keyActions: ["去集中棚", "防触电上报", "别借底商插线"] }
      }
    }),

    "security-night-follow-001": makeRichCase({
      duration: "3 分钟", difficulty: 2, intelTitle: "夜间出行情况", intelBadge: "治安防护", actorName: "后面黑影", actorRole: "同方向可疑人影", expInitMeter: 34,
      intelFields: [
        { id: "location", label: "当前路段", value: "22:40 宿舍楼西侧偏僻暗路", tone: "warn" },
        { id: "behavior", label: "对方状态", value: "待查看（连续几次跟着拐弯）", tone: "muted", lockedUntilClue: "sc1" },
        { id: "shelter", label: "亮灯去处", value: "待查看（附近岗亭、店铺与监控区）", tone: "muted", lockedUntilClue: "sc2" },
        { id: "call", label: "求救联络", value: "待查看（打语音还是慢慢发文字）", tone: "muted", lockedUntilClue: "sc3" },
        { id: "contact", label: "校园保卫", value: "保卫处24h(23508962·津南85358962) / 110", tone: "safe" }
      ],
      expAct1: {
        lines: [
          { speaker: "夜归现场", text: "晚上十点四十自习完走回宿舍，路上灯光不太亮，身后二十米左右的脚步声跟着你拐过了两个路口。", kind: "system" },
          { speaker: "个人念头", text: "是不是我太紧张了？万一恰好同一幢楼的同学回头看了多尴尬……前头右拐有条抄近的黑窄道能少走两分钟，左前方主路挺亮要稍微多绕半圈。", kind: "self" },
          { speaker: "夜归现场", text: "你下意识加快半拍步子，背后那个脚步间隔两秒竟然也跟着紧了一紧。", kind: "alert" }
        ],
        prompt: "心里觉得不太对劲，前面刚好岔开一条暗近道和一条明亮主路，你走哪边？",
        choices: [
          { id: "s1_main", text: "宁可绕远两分钟也要拐上亮灯的主干道，不拿尴尬赌安全", tag: "走明亮大路", riskDelta: -12, isOptimal: true, feedback: "你拐上灯火亮着的主路，可没想到借着车灯反光一看，后面那个脚步也跟着拐上主路了。", next: "act2_clue" },
          { id: "s1_peek", text: "放慢几步假装低头调手机屏幕亮度，偷偷用玻璃反光瞟一眼身后距离", tag: "借玻璃反光看一眼", riskDelta: 8, feedback: "斜着眼看见对方戴着帽子没怎么看路，你走快他步子也猛迈快了。", next: "act2_clue" },
          { id: "s1_shortcut", text: "想着别自己吓自己了，低头快步扎进漆黑窄小近路图快到楼下", tag: "低头进黑窄路", riskDelta: 24, feedback: "黑漆漆两边树荫一盏灯没有，脚步声咚咚拉近到不到十米，你急忙加速往出口亮灯大街跑。", next: "act1_relaxed" }
        ],
        relaxedBranch: {
          lines: [{ speaker: "现场情况", text: "小路尽头正好连着亮灯的主大街和校门 24 小时便利店，后面人快步逼近到十米左右。", kind: "alert" }],
          prompt: "身后脚步明显加快，先一边走一边迅速摸清周边安全点：",
          choices: [
            { id: "sr_check", text: "大步直扑前方灯光亮且有人值守的店面或岗亭", tag: "靠拢亮灯人多处", riskDelta: -8, isOptimal: true, feedback: "灯光和第三方人员能马上挡出安全距离。", next: "act2_clue" },
            { id: "sr_confront", text: "站在原地猛转过身冲身后大声质问“你一直跟着我干嘛！”", tag: "站偏僻处回头喝问", riskDelta: 18, feedback: "附近正没人且黑，回头直接冲突只怕逼得对方动手，抓紧先去有人灯亮的地方！", next: "act2_clue" },
            { id: "sr_earphone", text: "把双耳降噪耳机戴上放起歌稳一稳心跳，不看后面闷头往前紧走", tag: "戴耳机低头硬走", riskDelta: 20, feedback: "耳朵一旦塞严实完全听不见后面是快跑还是靠上来，太被动了，快看下周边依托点。", next: "act2_clue" }
          ]
        }
      },
      expAct2Clues: {
        title: "走稳步子，边看清下面三点",
        prompt: "别停在暗处发抖，点开确认（至少查看 2 项继续）：",
        lines: [{ speaker: "现场情况", text: "一分钟不到就能测清楚到底是不是碰巧顺路，同时锁定能立刻进去躲的人多的地儿。", kind: "system" }],
        clues: [
          { id: "sc1", icon: "01", title: "十秒验证是不是顺路", summary: "用过马路和商店门口停步检验", verifyDetail: "你故意过马路停进一间亮着灯的店铺玻璃外停看两秒，对方也在街对面停脚盯着你，确认是恶意尾随。", riskDelta: -8, intelKey: "behavior", intelValue: "故意变向对方也跟着停" },
          { id: "sc2", icon: "02", title: "挑离得最近的亮灯安全屋", summary: "比较校卫岗亭与漆黑自家门洞", verifyDetail: "前方 30 米即有通宵值班的校门保卫岗亭及监控摄像头，走进去有保安看着安全感拉满。", riskDelta: -10, intelKey: "shelter", intelValue: "30 米就是亮灯保卫岗亭" },
          { id: "sc3", icon: "03", title: "电话直接叫人还是慢敲字", summary: "对比开语音通话与发微信文字", verifyDetail: "直接按出保卫值班电话或室友通话大声念清“我已到岗亭门口你们下来吧”，声一放出去震慑力很强。", riskDelta: -10, intelKey: "call", intelValue: "语音直拨报错定位威慑大" }
        ]
      },
      expAct2: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "路况情况", text: "确实是在紧盯着你走！前方三十来米处亮着警灯的小亭子是保卫岗亭，右手拐进去则是你自己住的昏暗单元门洞。", kind: "system" }],
        prompt: "前面几十步就是分岔，手抓紧了手机，你冲哪边？",
        choices: [
          { id: "s2_guard", text: "快步直接拐进亮灯保卫岗亭当面求助，同时电联室友下楼一起来接", tag: "进岗亭叫室友接", riskDelta: -20, isOptimal: true, feedback: "才跨进亮灯岗亭跟门口保安刚张口说两句，马路边那个跟在后头的人立马转头朝阴影里溜了。", next: "act3_final" },
          { id: "s2_wechat", text: "走慢半拍低头在微信框里打长段字发给室友问“楼下有保安没”", tag: "边走边低头打长字", riskDelta: 14, feedback: "低头盯着手机屏幕走了十几米远，走慢了不说还丢了余光警惕，万幸正好凑到了岗亭边。", next: "act3_final" },
          { id: "s2_home", text: "不管三七二十一抢先冲到自己宿舍昏暗门洞前，抓紧刷卡准备关铁门甩开", tag: "钻进自己无人门洞", riskDelta: 30, feedback: "冲进无人单元门洞不仅把住在哪栋楼完全亮给对方看，缓闭门那一瞬差点被伸脚卡住。", next: "act3_final" }
        ]
      },
      expAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "值班保安", text: "来进屋坐会儿别怕！你回想一下那个人大概多大个头、穿啥颜色外套、最后拐往那边路走了？", kind: "other" }],
        prompt: "已经在亮堂的保卫岗亭里站稳脚跟了，接下来回家这一程怎么做？",
        choices: [
          { id: "s3_record", text: "喘匀气说清衣着特征和刚才那段路时间，让保安帮忙盯监控并陪同或者等室友接着回屋", tag: "留特征并陪护回去", riskDelta: -16, isOptimal: true, feedback: "保安马上按着那个时间和路口查起监控并派出巡逻车把你一路看送回宿舍楼刷卡门内，同楼几个夜归同学也得了提醒。", next: "safe_perfect" },
          { id: "s3_quiet", text: "岗亭坐了五分钟瞄着外边没人了，没留个身高穿着描述就急着自己回寝了", tag: "没留特征就自回", riskDelta: 6, feedback: "虽然没出意外回到寝室，但没人知道长啥样、从哪窜的，这片夜间隐患还留着。", next: "safe_stopped" },
          { id: "s3_solo_back", text: "觉得站几分钟天冷，谢绝保安陪一段的好意，又独自一人循原路回去了", tag: "独自走原路回去", riskDelta: 28, feedback: "坏人可能刚才根本没走远，就蹲前边黑路口角抽烟等着人再次单独出来。", next: "danger_incident" }
        ]
      },
      expEndings: {
        safe_perfect: { grade: "S", outcome: "safe", badge: "稳妥脱身", title: "相信那点直觉走亮路，借岗亭陪护回宿", summary: "没拿面子和尴尬去赌，故意变向测试出来异常后直扑保卫岗亭，还说清楚穿着特征让人陪着走进宿门。", review: "晚上走夜路千万别替别人着想“怕尴尬”。万一真出事，哪怕早拐进去一家 24 小时小卖部买瓶水都能救大命。", advice: ["夜间出行只走大路，耳机顶多戴一边或者根本不戴降噪", "发现被跟坚决不急着回自己暗门洞，只找开着门亮着灯人多的地方躲", "安稳进去以后顺口把样貌时间交待安保，并让人结伴接走"], keyActions: ["信任自己直觉", "只去亮灯人多处", "绝不暴露暗门洞", "留特征结伴返寝"] },
        safe_stopped: { grade: "A", outcome: "safe", badge: "甩开尾随", title: "自己安全进了安全地界，多留个特征描述更好", summary: "总算借着亮光把不安人影甩开没受伤害，只是中间用手机发长文字耽误了些观察，或者没留衣着描述就回宿舍。", review: "保卫处能多早查清一个半夜乱转的人，下一个晚归同学就多一分安全。", advice: ["脱身到安全区记得顺便提一下身高、衣物颜色与拐角去向"], keyActions: ["走亮大路", "不走黑窄巷", "跟安保留特征"] },
        danger_incident: { grade: "C", outcome: "danger", badge: "涉险遭遇", title: "进了没人的暗巷或独进自家楼洞，暴露位置被贴近", summary: "怕麻烦怕绕远钻暗路、塞上降噪耳机，或者慌里慌张拐回黑洞洞门前暴露住处、甚至自己走出安全区，给了对方可乘之机。", review: "夜晚省出的两分钟脚程，往往刚好给暗处盯梢的人留出下手盲区。", advice: ["感受不对立马撤往灯光跟保安位置，死也不回暗门洞", "真到岗亭了等室友下来接或者请保安巡逻车送到底"], keyActions: ["不走黑近道", "不戴降噪耳塞", "必须结伴回宿"] }
      },
      helperIntelFields: [
        { id: "mood", label: "朋友状态", value: "电话里小声呼吸发紧，还担心会不会想多了", tone: "danger" },
        { id: "risk", label: "路段状况", value: "灯光不太行的小路，距离南门岗亭约百米", tone: "warn" },
        { id: "verify", label: "线上配合", value: "待保持不断通话，指着往亮口走", tone: "muted", lockedUntilClue: "shc1" },
        { id: "support", label: "接应人手", value: "校门保安 / 同寝室友下楼一起接", tone: "safe" }
      ],
      helperAct1: {
        lines: [{ speaker: "朋友小文（电话声音发抖）", text: "我刚出图书馆，后面那个人跟我绕了三个弯了，但我怕是顺路同学回头看一眼太丢脸，我挂电话跑快回楼洞行吗？", kind: "other" }],
        prompt: "朋友正紧慌张又爱面子想挂电话去自己暗门洞，你在电话这头第一句话说什么？",
        choices: [
          { id: "sh1_hold", text: "“绝对不挂电话！丢脸啥呀直觉最重要，一边跟我扯着大声说话一边去南门岗亭！”", tag: "不挂线直接指岗亭", riskDelta: 25, isOptimal: true, feedback: "听到你这句话小文瞬间有了底，没挂电话立刻调头加快步子顺大路朝岗亭去了。", next: "act2_clue" },
          { id: "sh1_comfort", text: "“哎呀学校里面半夜哪有那么多坏人，八成哪个社团刚散会，自己跑快两步就没事！”", tag: "盲目宽慰没事", riskDelta: -26, feedback: "刚安抚这句差点真害她挂掉电话进黑暗巷子，幸好她听到后头又窜快几步才慌着接着喊你。", next: "act2_clue" },
          { id: "sh1_text", text: "“我在排位关键局呢不太方便一直通麦，你先发个微信位置过来，有真事敲字喊我！”", tag: "打游戏推拖等文字", riskDelta: -28, feedback: "危急当口敲文字根本回不过来，小文那头听见你挂声线心里更孤慌，你赶紧收起游戏集中陪她！", next: "act2_clue" }
        ]
      },
      helperAct2Clues: {
        title: "保持电话别挂，顺手引导她确认三点",
        prompt: "让她在通话当中一步步走稳（至少确认 2 项）：",
        lines: [{ speaker: "现场情况", text: "这通电话不光定她的心，还能顺着听筒放声音出去吓住背后的人。", kind: "system" }],
        clues: [
          { id: "shc1", icon: "01", title: "立刻摸清她在校园哪条路", summary: "顺着明显的路灯门牌确认定位", verifyDetail: "确认她正在西门大路路口，前方四十步就是保安值班亮灯南门岗亭。", riskDelta: 12, intelKey: "verify", intelValue: "定准坐标和 40 米外南门岗亭" },
          { id: "shc2", icon: "02", title: "用较大音量说给背后人听", summary: "让电话那头放一句“马上碰头”", verifyDetail: "让她大声说一句“我快走近南门岗亭啦，你们几个和保安站在门口那块等我就行”，听见后面脚步明晃晃一顿。", riskDelta: 12, intelKey: "risk", intelValue: "大声通报位置威慑了对方" },
          { id: "shc3", icon: "03", title: "叮嘱别单独进自己宿舍单元", summary: "把住址先藏住只往店面和岗亭走", verifyDetail: "说死在看到你或者保安以前，坚决不到自己昏暗门洞前按门禁。", riskDelta: 10, intelKey: "mood", intelValue: "朋友边大声通话边顺利跨近岗亭" }
        ]
      },
      helperAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "朋友小文", text: "我进岗亭屋里亮灯处了！刚才那男的在离这儿十几米外突然定住转身溜走了……我现在脚还有点发软。", kind: "other" }],
        prompt: "小文站到明亮岗亭里面了，后面这最后一点路你接应得怎么做才算彻底踏实？",
        choices: [
          { id: "sh3_escort", text: "一直保持通话别断，马上叫上另一个室友快步去岗亭碰头、帮留特征再护回宿", tag: "双人快步下楼接走", riskDelta: 20, isOptimal: true, feedback: "你们两个人很快赶到岗亭会合，向值班安保指明了刚才路线和时间后一路陪回宿舍，一点儿余险没留。", next: "helper_perfect" },
          { id: "sh3_hangup", text: "听她说人都溜走了也就吐口气把线挂了：“行那安全了，等会稳一稳你自己走回屋吧。”", tag: "到岗亭便自己挂线", riskDelta: -8, feedback: "对方到底走彻底没还不一定，让受到惊吓、腿都在软的同学最后那段路还一个人孤单走。", next: "helper_partial" },
          { id: "sh3_chase", text: "气不过叫小文在暗边指个方向，自己跑去顺路追上去打那家伙一顿出气", tag: "顺路口孤身追打", riskDelta: -28, feedback: "夜里根本没摸清对方身手、有没有帮手和身上揣没揣锐器，自己追过去容易吃亏受伤。", next: "helper_failed" }
        ]
      },
      helperEndings: {
        helper_perfect: { grade: "S", outcome: "safe", badge: "护送到底", title: "不断线陪走亮路，喊室友下楼一起接进门", summary: "你当场认可她的恐惧直觉没有取笑，一直通话指引去向亮堂岗亭，还喊人亲自赶下楼接住，帮着保卫留了线索。", review: "同学夜路心里慌时打来的求助电话，最稳的一句就是：“别挂，大声走去岗亭，我们马上下来接你。”", advice: ["任何同学跟你说“好像有人跟”千万别笑话多心", "持续语音、指引公共亮灯区、双人一起赶到安全点接回门"], keyActions: ["肯定她的直觉", "电话坚决不挂", "引往亮灯岗亭", "喊人亲自接回宿"] },
        helper_partial: { grade: "B", outcome: "warning", badge: "最后差半截", title: "指路到了岗亭，最后百米还是让她自己走了", summary: "前面稳住指路那段干得非常漂亮，就差到达岗亭之后早早挂线，没有陪走完进楼最后一段路。", review: "把受惊吓的人彻底接进自己楼门刷卡里面，才算交差。", advice: ["结伴过去多花几分钟迎一下"], keyActions: ["亲身去接进楼", "帮着跟保安复述特征"] },
        helper_failed: { grade: "C", outcome: "danger", badge: "帮错方向", title: "宽心挂电话不理，或者冲动追人反陷危险", summary: "拿自己平时没事去安慰她别疑神疑鬼，甚至放着她挂了线，或者事后热血上头一个人摸黑追抓可疑人员。", review: "真坏人藏没藏家伙谁也不知道，追查抓捕千万交由校内保安与警察来做。", advice: ["绝不冷落夜晚求助的同学", "不逞能单枪匹马追击"], keyActions: ["保持语音陪伴", "抓人交给安保"] }
      },
      observerIntelFields: [
        { id: "source", label: "资料来源", value: "保卫处夜归防范通报", tone: "neutral" },
        { id: "type", label: "涉及场景", value: "治安安全 · 夜间防尾随", tone: "warn" },
        { id: "goal", label: "复盘重点", value: "辨别尾随征兆与正确避险", tone: "safe" }
      ],
      observerStage1: {
        title: "第一步 · 挑出夜归涉险的异常细节",
        instruction: "翻看事件前后回忆记录，标出 3 个预示险情与自误习惯的关键细节：",
        logs: [
          { id: "sl1", time: "22:40", speaker: "门禁记录", text: "学生晚上十点四十自习完毕，沿常见路径往生活区走。", isRedFlag: false, reason: "正常校园学业规律作息。" },
          { id: "sl2", time: "22:42", speaker: "监控画面", text: "该学生特意折拐了三条路并走进路边店面门外一顿，后面陌生人依然同向拐弯并放慢步子停看。", isRedFlag: true, reason: "多次反常路线拐弯甚至停顿还一直贴着，已基本排除恰好同路的可能。" },
          { id: "sl3", time: "22:43", speaker: "当事人回忆", text: "“害怕万一真顺路太尴尬，干脆抄旁边一盏灯没亮的近道小巷闷头快跑回去。”", isRedFlag: true, reason: "压下自己警觉直接躲进盲区暗道，是夜归遇到威胁时最致命的错判。" },
          { id: "sl4", time: "22:44", speaker: "现场照片", text: "戴着双耳全包降噪耳机放着音乐，两眼垂低在打大段手机文字。", isRedFlag: true, reason: "耳聋眼盲一样彻底丢掉了周边空间距离和身后加速奔跑的察觉力。" },
          { id: "sl5", time: "22:45", speaker: "环境方位", text: "转过街口前三十步即有一座亮着蓝白警灯的校门值班保安室。", isRedFlag: false, reason: "可随时靠入的现成安全依靠点。" }
        ]
      },
      observerStage2: {
        title: "第二步 · 选出最保底的自保路线",
        instruction: "疑心后面被尾随后，哪一步应对最能毁掉对方的念头、保护自身？",
        nodes: [
          { id: "sn1", label: "拐向大灯敞亮主干路 → 语音接通安保或同学 → 直接进亮着灯的人多店铺或岗亭", desc: "让灯光、高空监控和陌生第三方彻底打乱对方下手的私密条件。", isBest: true, feedback: "直接正中要害。不进孤僻环境而朝人多光亮处挤，是最有效防尾随的硬办法。" },
          { id: "sn2", label: "发足狂奔冲进自己住宿舍漆黑楼道门洞，迅速一把把防盗门拉上", desc: "暗门洞自己孤立无援，还等于当着对方眼睛指出“我就住这号楼”。", isBest: false, feedback: "哪怕躲进门洞里，如果被对方在门合上一瞬顶住门框或者记住住址，后续隐患更难办。" },
          { id: "sn3", label: "就在黑树林边停步转身，叉腰喝问对方“一路跟着我想干嘛”", desc: "周围黑灯瞎火没帮手，挑衅激怒陌生人的风险不可控。", isBest: false, feedback: "孤身处在暗处时极力避免主动言语冲撞。" }
        ]
      },
      observerStage3: {
        title: "第三步 · 到岗亭后和安保说哪 4 件事最有帮助",
        instruction: "顺利退入校园亮灯岗亭或打通保卫处之后，选出哪 4 项最重要：",
        options: [
          { id: "sr1", text: "清晰复述那人的大致身形高矮、外套裤子颜色和帽子配饰特征", required: true, feedback: "值班保安第一时间能在各路探头视频上直接圈出人。" },
          { id: "sr2", text: "大致指明从哪块路口开始感到不对劲、最后对方朝哪个巷口散开", required: true, feedback: "准确回放前后十来分钟校园路面录像的关键点。" },
          { id: "sr3", text: "立刻告诉安保人员自己现正处在哪个安全岗亭或商店名下", required: true, feedback: "防止巡逻机动队员找不到人在哪接应。" },
          { id: "sr4", text: "必须等赶来的朋友或者巡逻保卫跟着走到门里头再分开", required: true, feedback: "防对方并不真离开，只是故意缩进前边暗角再守着等你落单。" },
          { id: "sr5", text: "在岗亭歇五分钟看门口没事，自己顺路悄悄跟一段看那坏人住在校外哪里", required: false, feedback: "绝对不能干！学生自己反过来暗跟踪陌生嫌疑人极容易招来报复冲突。" },
          { id: "sr6", text: "嫌麻烦不想惊动值班室，随口只发一条校园匿贴说“某块最近怪吓人的”", required: false, feedback: "只发模糊感慨无法帮助校园巡逻查明时间点和监控人影。" }
        ]
      },
      observerEndings: {
        observer_excellent: { grade: "S", outcome: "safe", badge: "复盘到位", title: "把夜间走亮路、靠岗亭、留特征练透了", summary: "你看破了爱面子怕尴尬走黑近路和戴降噪的坑，熟知怎么绕去亮店和岗亭以及留特征让人结伴迎送。", review: "对安全来说，“想多了白走两百米”是赚到，“懒得尴尬钻了暗道”才可能真后悔。", advice: ["走夜路收好降噪耳机、别低着头看字", "往有人有灯的保安室与便利店走，不暴露自家门牌"], keyActions: ["信直觉走亮路", "往人多亮店躲", "报特征结伴回"] },
        observer_good: { grade: "A", outcome: "safe", badge: "完成复盘", title: "记住夜归防尾随这几个主要诀窍", summary: "记住遇到不对别忍别硬走暗巷、保持耳听八方，向明亮人群靠拢并提前叫住室友迎一下。", review: "把保卫电话置顶在拨号键盘第一位，用不着时最安稳。", advice: ["存入学校保卫 24 小时值班电话于快捷联系人"], keyActions: ["去亮灯区", "语音通话不挂", "保安朋友陪同"] }
      }
    }),

    "lab-chemical-waste-001": makeRichCase({
      duration: "3 分钟", difficulty: 2, intelTitle: "实验室废液情况", intelBadge: "废液分类", actorName: "嘉琪", actorRole: "急着下班吃饭搭档", expInitMeter: 33,
      intelFields: [
        { id: "location", label: "作业位置", value: "化学实验室通风橱旁废液架", tone: "warn" },
        { id: "liquid", label: "烧杯余液", value: "待查看（没贴任何标签的不明残液）", tone: "muted", lockedUntilClue: "wc1" },
        { id: "barrel", label: "墙角废桶", value: "待查看（标签磨得看不清的旧桶）", tone: "muted", lockedUntilClue: "wc2" },
        { id: "reaction", label: "混倒反应", value: "待查看（酸碱不相容会怎样）", tone: "muted", lockedUntilClue: "wc3" },
        { id: "contact", label: "责任渠道", value: "实验室安全负责人 / 保卫处(23508962·85358962)", tone: "safe" }
      ],
      expAct1: {
        lines: [
          { speaker: "同组嘉琪", text: "五点半食堂红烧肉快抢空了！最后半杯就剩四五十毫升洗液，写标签装瓶太慢，咱直接顺手倒进地上那个大桶就下楼吧。", kind: "other" },
          { speaker: "实验台现场", text: "手里小烧杯上一张签纸也没有；而地上那个半满的蓝色塑料大桶外皮字迹也磨掉了一半，看不清底下本来装什么酸还是有机相。", kind: "system" },
          { speaker: "同组嘉琪", text: "真没事儿，我师兄平时急着赶饭点有时候也顺手倒一点，走晚了窗口没热菜了！", kind: "other" }
        ],
        prompt: "饿着肚子又急着收工，嘉琪手里正晃着烧杯朝未知废液桶倾身过去，你怎么决定？",
        choices: [
          { id: "w1_stop", text: "先伸手把杯子和桶挡一下：“几十毫升都不准盲倒，放进通风橱看清再走”", tag: "先按住放通风橱", riskDelta: -12, isOptimal: true, feedback: "俩人在通风橱边停了下来，先把没贴条的余液放稳再去仔细对一对齐备账本和桶标。", next: "act2_clue" },
          { id: "w1_doubt", text: "站旁边心里也拿不准：“好像不对劲吧，咱凑上去仔细辨一下桶上模糊字再倒？”", tag: "心里打鼓先看桶", riskDelta: 8, feedback: "蹲到桶边一瞅，残缺标签只隐约剩一个“卤”还是“酸”字边角，根本辨不清到底是什么。", next: "act2_clue" },
          { id: "w1_allow", text: "觉得几十毫升跟水一样稀能有多大事，顺手帮他抬开废液桶盖子让他倒快点", tag: "图快帮着掀桶盖", riskDelta: 24, feedback: "桶盖才掀开一条缝，一股尖锐刺鼻的酸雾直接呛进鼻子，俩人吓得猛捂着鼻子倒退一步。", next: "act1_relaxed" }
        ],
        relaxedBranch: {
          lines: [{ speaker: "现场情况", text: "桶里面不仅刺鼻，微弱还泛着一点残留反应的气味，盲目倒东西下去真有可能往外喷脸。", kind: "alert" }],
          prompt: "幸亏没倒进去了！站在通风橱前面先查明这几样条件：",
          choices: [
            { id: "wr_check", text: "先拿盖子给旧桶虚盖好，老老实实对清液体和桶上归属再说", tag: "盖好桶再对清楚", riskDelta: -6, isOptimal: true, feedback: "定下心来看完台账才躲过了爆桶一劫。", next: "act2_clue" },
            { id: "wr_pour_sink", text: "桶装看不清就不管桶了，端到水池边拧开最大水龙头直接往水池里冲了算", tag: "凑水龙头冲走", riskDelta: 26, feedback: "刚拧水龙头就被对面值班博士师兄一把打住手：“剧毒腐蚀液往水管倒还想不想要整层下水啦！”", next: "act2_clue" },
            { id: "wr_hide", text: "懒得费心思查标签，直接把那个敞口小烧杯塞到实验桌里侧打算明天再来弄", tag: "敞口推桌里过夜", riskDelta: 18, feedback: "没贴名的不明液体敞着放桌上对明天早来做清洁或接实验的人简直是隐形陷阱。", next: "act2_clue" }
          ]
        }
      },
      expAct2Clues: {
        title: "核对这几项实验室收尾实情",
        prompt: "点击确认下面这些细节（至少核查 2 项）：",
        lines: [{ speaker: "现场情况", text: "实验室事故很多就出在收工前省掉一两分钟的那两步。", kind: "system" }],
        clues: [
          { id: "wc1", icon: "01", title: "翻记录找清烧杯里装的啥", summary: "回顾刚才实验反应加过什么料", verifyDetail: "本子写着反应最后加了高浓度强碱及部分还原性有机洗液，跟强酸和氧化剂剧烈排斥。", riskDelta: -8, intelKey: "liquid", intelValue: "强碱带有机相，忌混酸性废液" },
          { id: "wc2", icon: "02", title: "对台账确定大桶归属分类", summary: "查废液台账或残存标志边缘", verifyDetail: "大桶原属于“含卤酸性废液专用桶”。刚才几十毫升碱倒进去，酸碱放热瞬间能带喷着酸雾冲出桶口。", riskDelta: -12, intelKey: "barrel", intelValue: "这是含卤酸性桶，绝对不能倒" },
          { id: "wc3", icon: "03", title: "看清规范怎么暂存和写贴条", summary: "查实验室分装与登记规范", verifyDetail: "拿专用的干爽回收瓶分别按有机、酸、碱分类收妥，用防水笔标上主要成分、日期和责任人才能离场。", riskDelta: -8, intelKey: "reaction", intelValue: "须分类单独装瓶并清晰贴纸" }
        ]
      },
      expAct2: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "同组嘉琪", text: "卧槽……幸亏刚才没一股脑倒进去，酸性桶倒强碱那不是直接喷溅出来嘛！这杯现怎么收拾完走？", kind: "other" }],
        prompt: "既然已经明白不能混进那只桶里，当下怎么按规范把这杯余液收好？",
        choices: [
          { id: "w2_label", text: "戴好手套进通风橱分入对应碱性收集瓶（或单独装净空瓶），写全成分日期名字签再登记", tag: "分瓶写清成分签", riskDelta: -18, isOptimal: true, feedback: "一共也就多花了两分钟拿笔写标签和塞进防漏盘，既规矩又清清楚楚。", next: "act3_final" },
          { id: "w2_unlabel", text: "确定找对另一只碱性专桶倒进去了，但那桶本身旧签本来也花掉了一块，自己懒得补字记录", tag: "倒对桶没补写记录", riskDelta: 12, feedback: "这回你是没倒错，可连个清晰字条日期也没补写，下一位做实验同学过来照样迷茫。", next: "act3_final" },
          { id: "w2_sink", text: "琢磨不过几十毫升加满一桶自来水冲稀几百倍，顺水池子放下去算了", tag: "接一大桶水稀释冲走", riskDelta: 32, feedback: "有机和危废溶液排进城市公共水池触发了在线监测排查，学院安全员立刻介入通报追责！", next: "danger_incident" }
        ]
      },
      expAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "实验室现场", text: "手里那杯总算分类收进对应瓶里写完标签了，关灯准备锁门前扫一眼角落——先前那个标签被磨得花花绿绿的旧酸性桶，盖子好像也有点松滑扣不上。", kind: "system" }],
        prompt: "迈出门最后关灯的一步，对那只公共模糊旧桶顺带做什么？",
        choices: [
          { id: "w3_finish", text: "拧紧桶盖塞入防漏底座盘，拿马克笔在旧桶外补上清晰提示并拍照报给安全员清运", tag: "补写标牌报安全员", riskDelta: -16, isOptimal: true, feedback: "新瓶分类妥当，连那只公用旧桶的模糊签也补清并通报安全员记着及时清掉，两全其美。", next: "safe_perfect" },
          { id: "w3_rush", text: "既然自家那杯妥当了，那只老桶又不是自己这回用的，随手拉门关灯去食堂吧", tag: "只扫自家门前雪", riskDelta: 6, feedback: "你自己没出岔子，只是下个同门做实验过来面对那只缺标的旧桶照样要头大。", next: "safe_stopped" },
          { id: "w3_cap_tight_hot", text: "假使刚才混了一点残液有点轻微冒微泡，直接把盖子死命死死拧死塞进不通风暗柜", tag: "有微泡还死拧瓶盖", riskDelta: 32, feedback: "残留反应慢慢产气又无处释放，半夜瓶内压力憋满爆裂，毁了一整架子器材试剂。", next: "danger_incident" }
        ]
      },
      expEndings: {
        safe_perfect: { grade: "S", outcome: "safe", badge: "操作规矩", title: "不瞎倒不冲水池，连公用旧桶也顺手补了字", summary: "在饿肚子赶时间时没有图方便瞎倒或者排去下水道，老老实实另找容器单独贴好成分签，甚至还把公用模糊旧桶补齐报给负责人。", review: "实验室危废出事从不是“倒得不够多”，只要成分撞在一块，几十毫升在窄口里炸出来的压力足以伤眼睛。", advice: ["看不懂标的废液桶和没签条的瓶子，一口也不能往下灌", "实验室水池子只接普通洗涤洁净水，绝对不充当危废泄洪道", "容器稍微有点产气鼓涨发热，千万别拧死死密封盖子"], keyActions: ["拒绝盲目混倒", "绝对不排下水道", "分类装瓶写清名", "遇模糊旧桶顺手报"] },
        safe_stopped: { grade: "A", outcome: "safe", badge: "管好了本组", title: "自己操作没违规，对公共模糊旧桶差这一句话", summary: "至少守住不乱混、不偷倒下水道的规则，不过看到大家共同用的模糊废液桶没顺带补个字条或招呼负责员清理。", review: "同一间通风橱下做实验，帮大家顺手补一笔标签，其实就是护着自己明天不踩坑。", advice: ["见到谁留的废桶签掉光了，随手拍给负责安全管理的老师或师兄"], keyActions: ["单独分瓶装", "写好标签再走", "看见旧桶报错"] },
        danger_incident: { grade: "C", outcome: "danger", badge: "操作闯祸", title: "瞎倒、倒进下水道或者把产气废液盖拧死", summary: "为了省三分钟抢饭，盲目冲倒在未知大桶里、偷排往自来水池或者闷死了正在产气试剂瓶，酿出实验室爆瓶或污染事故。", review: "实验做三个钟头，省最后两分钟贴条搞砸整台机器甚至挨伤，最冤不过如此。", advice: ["万一已经错混发生微微鼓气或温热，绝对不能盖严盖子硬锁暗柜，迅速移入通风橱留出泄压口并上报"], keyActions: ["不瞎混倒不排池", "产气绝对不能死盖"] }
      },
      helperIntelFields: [
        { id: "mood", label: "搭档态度", value: "饿着肚子心急去干饭，觉得这点残液没关系", tone: "warn" },
        { id: "risk", label: "眼前隐患", value: "未知强碱洗液对着标签发花的旧酸性大桶", tone: "danger" },
        { id: "verify", label: "搭把手指引", value: "待一起对实验记录并帮找新空瓶", tone: "muted", lockedUntilClue: "whc1" },
        { id: "support", label: "可请教", value: "实验室安全负责老师 / 当班高年级师兄", tone: "safe" }
      ],
      helperAct1: {
        lines: [{ speaker: "同组嘉琪", text: "走哇食堂好菜都要抢空了，这烧杯就底儿那点清汤水一样的液体，帮我把那个大桶盖拎一下我顺手倒了！", kind: "other" }],
        prompt: "搭档举着没有标签的烧杯让你帮他掀大桶盖子倒掉，你怎么劝他？",
        choices: [
          { id: "wh1_stop", text: "“别掀盖！真撞成酸性桶一口溅脸上去饭全吃不成了，我帮你拿个瓶写字，两分钟齐活一起去。”", tag: "拦截加搭手写标签", riskDelta: 24, isOptimal: true, feedback: "你说你一块儿帮着拿瓶写字省时间，嘉琪一下收回烧杯跟你凑去看台账了。", next: "act2_clue" },
          { id: "wh1_yield", text: "“哎呀那我往边上站两米远你快点倒，千万别溅到我白大褂上。”", tag: "嘴上提醒还让对方倒", riskDelta: -26, feedback: "嘴说小心身体往边躲反而等于纵容对方瞎倒，桶口那点刺鼻味道一下窜了出来把两人逼停。", next: "act2_clue" },
          { id: "wh1_sink", text: "“大桶看着不太对别往里倒了，端那边去开最大水龙头直接顺管冲走不更快！”", tag: "出主意让他倒下水道", riskDelta: -30, feedback: "水池排放实验室废液属于重大违规排污，马上反应过来按规范分装吧！", next: "act2_clue" }
        ]
      },
      helperAct2Clues: {
        title: "搭把手一分钟查清这三点",
        prompt: "帮心里急躁的搭档很快办利索并看清风险（至少核对 2 项）：",
        lines: [{ speaker: "现场情况", text: "光批评慢吞吞没用，帮他找全空容器和记录本最能留住他。", kind: "system" }],
        clues: [
          { id: "whc1", icon: "01", title: "举几个少量爆桶的实事", summary: "别觉着几十毫升烧不起来", verifyDetail: "多少高校眼部烫伤就是倒那最后的几十毫升不兼容尾液进大桶瞬间喷起的。", riskDelta: 12, intelKey: "verify", intelValue: "彻底压下少量无所谓的念头" },
          { id: "whc2", icon: "02", title: "翻出桌面记录对清组成", summary: "看一眼之前用过的溶剂药品", verifyDetail: "确认刚刚那杯明显是强碱液加有机冲洗液，碰进边上酸桶当场就能出大反应。", riskDelta: 12, intelKey: "risk", intelValue: "搞清属于碱性带有毒有机相" },
          { id: "whc3", icon: "03", title: "顺手帮抓来回收瓶与签纸", summary: "两人分工三下写清密封好", verifyDetail: "你帮着撕下防水贴签递过去黑笔写齐名称日期，没过一分钟安安全全放进了防漏托盘。", riskDelta: 10, intelKey: "mood", intelValue: "安心合作不再毛手毛脚" }
        ]
      },
      helperAct3: {
        timeoutChoiceIndex: 1,
        lines: [{ speaker: "同组嘉琪", text: "真悬！今天多亏你给我递个瓶子搭把手，要不我就稀里糊涂倒错了。墙角那个标签早就糊成黑团的老旧大桶咱不管了吧？", kind: "other" }],
        prompt: "新容器收整归位好了，离屋之前针对那个发糊公共旧桶还缺啥动作？",
        choices: [
          { id: "wh3_all", text: "一并放妥在防漏盘登记好，把发糊无名的旧桶拍张照发安全员老师补标后关水电去吃饭", tag: "登记并把旧桶报给老师", riskDelta: 20, isOptimal: true, feedback: "新瓶老实摆上盘，那个公共的糊桶也很快得老师过来补全名条及时处理清运。", next: "helper_perfect" },
          { id: "wh3_only", text: "“那又不是咱们倒的，八成上届师兄遗留的不管了，走吧吃饭去！”", tag: "留着无名旧桶不管", riskDelta: -6, feedback: "你跟嘉琪今天保稳了，等第二天刚来的师弟面对那只糊桶照样头皮发麻不知能不能倒。", next: "helper_partial" },
          { id: "wh3_mix", text: "看着桌边还有几个零星水瓶装不满，叫嘉琪顺手挑只最大的桶全并进一只省得占位置", tag: "叫他把零散全倒一起", riskDelta: -30, feedback: "刚分出来的不同性质尾液又全混一块开始在桶底冒泡发热。", next: "helper_failed" }
        ]
      },
      helperEndings: {
        helper_perfect: { grade: "S", outcome: "safe", badge: "靠谱搭档", title: "伸把手递瓶子写了标，顺道管好模糊公共桶", summary: "你一句“我搭把手两分钟搞定”打消了同伴急着走的心，把自己的分装妥当又把糊桶报清。", review: "看到身边人急着省事时，上去帮他递纸拿瓶分担一把，比站在旁边批评他懒强得多。", advice: ["在同伴想省事偷懒的时候搭一把手分担最能拦下事故"], keyActions: ["拦住盲倒", "协作贴好签", "顺手报错旧桶"] },
        helper_partial: { grade: "B", outcome: "warning", badge: "帮了一半", title: "自己这组收干净了，公共旧桶留着给别人猜", summary: "稳妥帮同伴管住了这杯废液，不过遇到公共用桶的模糊标签没顺道提醒负责人更换。", review: "实验大家庭每少一个无名桶，就少一半盲猜出错几率。", advice: ["见公共桶标志不清随手发个照片提示负责人"], keyActions: ["分瓶写清名", "顺带报糊桶"] },
        helper_failed: { grade: "C", outcome: "danger", badge: "瞎帮倒忙", title: "放纵盲倒、教唆下水道偷排或者并桶混装", summary: "为了早两分钟吃饭要么退开让人盲倒、要么出馊主意放自来水管冲走甚至叫全合并省地。", review: "实验室里只要图省事走捷径，没有哪一次不是留着炸雷给下一次。", advice: ["严厉拒绝水池直排", "严禁不懂成分往同只桶合并"], keyActions: ["不直排不混桶", "不替别人掀盲盖"] }
      },
      observerIntelFields: [
        { id: "source", label: "资料来源", value: "校园实验室危废安全规程", tone: "neutral" },
        { id: "type", label: "涉及场景", value: "实验室安全 · 废液处置", tone: "warn" },
        { id: "goal", label: "复盘重点", value: "找出无名瓶盲倒坑与安全收尾", tone: "safe" }
      ],
      observerStage1: {
        title: "第一步 · 挑出危废管理出错的地方",
        instruction: "看一遍事件过程记录，标出造成混倒产气甚至伤害风险的 3 处隐患点：",
        logs: [
          { id: "wl1", time: "17:30", speaker: "实验记录", text: "今天实验数据全部抄进台账确认完了，准备收拾实验桌台面。", isRedFlag: false, reason: "正常完结的记录步骤。" },
          { id: "wl2", time: "17:31", speaker: "现场照片", text: "桌边摆着半杯残留的无名溶液，烧杯壁上一丁点成分记号也没写。", isRedFlag: true, reason: "没有任何字条的无名残液，是导致日后他人或自己倒错的最主要源头。" },
          { id: "wl3", time: "17:32", speaker: "现场照片", text: "地面盛着废液的大塑料桶外签纸泡水脱落糊成白块，里面存着不知名液体。", isRedFlag: true, reason: "目标桶装什么压根辨不出来，直接倒东西进去随时出剧烈放热爆溅反应。" },
          { id: "wl4", time: "17:33", speaker: "当事人自述", text: "“怕错过饭点打算不核查直接混倒了，再不行开水龙头倒水池顺手冲了。”", isRedFlag: true, reason: "图快盲倒外加打算排进下水道，双双踩到实验室管理高压红线。" },
          { id: "wl5", time: "17:34", speaker: "设备条件", text: "实验室内靠墙装着强风力通风橱，架上也放有专门的新空白收集瓶。", isRedFlag: false, reason: "规范齐全的安全配套环境。" }
        ]
      },
      observerStage2: {
        title: "第二步 · 选出碰到存疑废液的正确应对",
        instruction: "手头残液或者墙角废液桶字迹花掉了，吃不准能不能倒在一块儿时该怎么做？",
        nodes: [
          { id: "wn1", label: "先放手暂停倒，在通风橱另找专用干净瓶独立密闭、写全成分找安全员确认", desc: "哪怕耽误三分钟，百分之百躲开错混喷溅、发烟起炸风险。", isBest: true, feedback: "只要心里有一丝不确定，用干净瓶单装并写清来源然后请教负责人就是硬道理。" },
          { id: "wn2", label: "拿吸管吸一丁点往旧桶里试探滴一两滴，看它冒不冒烟再倒整杯", desc: "危险反应几微秒内就能爆开，一两滴撞上了同样可以冲起火焰毒气。", isBest: false, feedback: "绝对不能拿危废桶做试错滴定实验。" },
          { id: "wn3", label: "直接拧死瓶盖锁进最里头不通风铁皮储物柜过夜，明天再细查", desc: "万一本身慢反应在产气，锁死在柜子里夜里气压顶爆了谁都躲不掉。", isBest: false, feedback: "得放在防漏底座盘和能通风暂存处，还要清楚标上“待确认成分”。" }
        ]
      },
      observerStage3: {
        title: "第三步 · 每次离开实验室前，废液管理必须做好哪 4 项",
        instruction: "收好实验台准备锁门之前，请挑出 4 项必须完成的规范步骤：",
        options: [
          { id: "wr1", text: "严格按有机、酸、碱及含卤分类单独装瓶，不乱混合", required: true, feedback: "守住不相容化学品不撞车的底线。" },
          { id: "wr2", text: "用防水笔清晰写全成分、浓度倾向、日期和本人姓名贴实", required: true, feedback: "每一罐瓶子永远都有主人、有去处，后续才不会成无名炸弹。" },
          { id: "wr3", text: "所有液体容器置于防漏托盘，若怀疑有微气反应切忌死拧瓶盖", required: true, feedback: "防漏加留泄压安全裕度。" },
          { id: "wr4", text: "发现公用废液桶满溢或者标签脱落，立刻拍照发给安全负责老师处理", required: true, feedback: "帮全课题组顺便除掉不定时安全盲区。" },
          { id: "wr5", text: "剩不到二十毫升的普通稀碱液，拿一大盆水彻底冲淡后倾倒入洗手池", required: false, feedback: "任何化学实验废液无论多少、怎么冲淡都不能往日常洗手池或下水道排放。" },
          { id: "wr6", text: "嫌专门的废液回收桶太占地方，借隔壁矿泉水空瓶装好写个简写放实验台底", required: false, feedback: "用日常饮料瓶装危险化学品极容易让不明真相的同学误当成饮料喝出致命悲剧。" }
        ]
      },
      observerEndings: {
        observer_excellent: { grade: "S", outcome: "safe", badge: "复盘到位", title: "把实验室废液分装、贴条与绝不直排记扎实了", summary: "你找出了无名杯、模糊旧桶与盲倒直排三大毛病，确定先用专用瓶分装写清再找人请教，也记住不拿矿泉水瓶装实验液体。", review: "“最后十分钟收好台子”跟做实验本身一样金贵，养成规矩就永远不用替偷懒埋单。", advice: ["坚决杜绝往矿泉水瓶装化学品、拒绝任何化学品往下水倒", "不清楚桶成分先单独盛放，不试滴不并桶"], keyActions: ["分门别类单独装", "写全防水签", "严禁进下水道和饮料瓶"] },
        observer_good: { grade: "A", outcome: "safe", badge: "完成复盘", title: "掌握了危废垃圾收尾的主要红线", summary: "只要死记不知成分绝不倒一起、绝不倾入自来水槽和不用日常饮水瓶暂存这几条，大多数废液事故就已经跟你无缘。", review: "每一份随手写上的标签都在保住大家。", advice: ["遇不明大桶立即找师兄或者负责老师确认为准"], keyActions: ["不清不混倒", "写清标签走人", "不用矿泉水瓶装"] }
      }
    })
  };

  const DOMAIN_TEMPLATES = {
    "反诈骗": {
      badge: "防骗提示",
      intelTitle: "事件线索汇总",
      fields: (item) => [
        { id: "channel", label: "来源", value: item.campusScene || "可疑信息渠道", tone: "warn" },
        { id: "lure", label: "对方话术", value: item.firstLure || item.hook || "高回报或制造紧迫感", tone: "warn" },
        { id: "clue1", label: "账号或链接", value: "待核对（看发件或收款户名性质）", tone: "muted", lockedUntilClue: "fc1" },
        { id: "clue2", label: "官方口径", value: "待核对（对照官方服务渠道）", tone: "muted", lockedUntilClue: "fc2" },
        { id: "authority", label: "联系通道", value: item.authority || "96110 / 校园保卫处", tone: "safe" }
      ],
      clues: (item, signs) => [
        { id: "fc1", icon: "01", title: "看资金往来和软件来源", summary: "核对是不是转给私人账号或装野软件", verifyDetail: `露出的毛病：${signs[0] || "资金流向私人账户或者走来路不明链接"}。`, riskDelta: -10, intelKey: "clue1", intelValue: "存在私人账号或外部跳转破绽" },
        { id: "fc2", icon: "02", title: "核对官方电话或学校平台", summary: "通过官方号码而非对方发的号核实", verifyDetail: `正规官方均不会要求脱离平台垫钱或转入所谓“安全账户”${item.authority ? `（可打 ${item.authority} 核实）` : ""}。`, riskDelta: -10, intelKey: "clue2", intelValue: "官方平台明确否定了该套说法" },
        { id: "fc3", icon: "03", title: "冷静一下看对方的套路", summary: "检查是不是正用时间卡死你做决定", verifyDetail: `越是拿“马上冻结、最后名额”催着转钱，越是急着不让你去找同学或保卫处核查。`, riskDelta: -8, intelKey: "lure", intelValue: "利用紧张焦虑阻断核实" }
      ],
      midPrompt: "对方不断在催你赶紧转账或发验证码，时间所剩不多，怎么选？",
      midOptions: (item, actions) => [
        { text: item.safeChoice || actions[0] || "坚决先挂掉电话或退群，直接走官方电话去核实清楚", tag: "先挂断走官方查", delta: -18, optimal: true, fb: "绕开骗子设计的步步紧逼节奏，一查便露了马脚。" },
        { text: "心里疑神疑鬼但又不肯直接拒绝，试着跟对方多聊两句套一套信息", tag: "继续搭话想套话", delta: 12, fb: "越是跟着对面步子聊下去，对方越容易拿新话术绕晕你。" },
        { text: item.riskyChoice || "担心误了期限或者舍不得沉没资金，先按对面说的打一笔看看", tag: "咬牙先转一笔试试", delta: 28, fb: "一旦开始往下转了，对面马上还有新的名目要求加码。" }
      ]
    },
    "消防安全": {
      badge: "消防隐患",
      intelTitle: "现场情况汇总",
      fields: (item) => [
        { id: "scene", label: "所在位置", value: item.campusScene || "校园用火用电场所", tone: "warn" },
        { id: "hazard", label: "风险苗头", value: item.hook || "冒烟发热或通道堆堵", tone: "danger" },
        { id: "clue1", label: "电源和可燃物", value: "待查看（设备旁有没有易燃遮挡）", tone: "muted", lockedUntilClue: "hc1" },
        { id: "clue2", label: "器材和退路", value: "待查看（电闸位置与畅通安全口）", tone: "muted", lockedUntilClue: "hc2" },
        { id: "authority", label: "联系通道", value: item.authority || "119 / 校保卫处 / 宿管", tone: "safe" }
      ],
      clues: (item, signs, actions) => [
        { id: "hc1", icon: "01", title: "看起火苗头和旁边遮挡", summary: "确认发烫或冒烟部件周围物品", verifyDetail: `现场问题：${signs[0] || "电器异常过热，且周围紧挨易燃物"}。`, riskDelta: -10, intelKey: "clue1", intelValue: "周边可燃遮挡加剧扩火" },
        { id: "hc2", icon: "02", title: "找准总电源和逃生畅通口", summary: "弄清能安全断电的开关以及退出方向", verifyDetail: `退身条件：${actions[0] || "优先在安全区切断电源，并留清逃生方向"}。`, riskDelta: -10, intelKey: "clue2", intelValue: "找清总闸与最近安全退出路" },
        { id: "hc3", icon: "03", title: "明确绝对不能错用什么办法", summary: "区分电火/油火是否允许用水扑", verifyDetail: "电火、油火和锂电池热失控都不能顺手提水泼，遇到烟大先喊人撤到外头报 119。", riskDelta: -8, intelKey: "hazard", intelValue: "弄清用错工具会加重险情" }
      ],
      midPrompt: "现场烟味和急躁情绪都在往上走，这会儿怎么处理最妥当？",
      midOptions: (item, actions) => [
        { text: item.safeChoice || actions[0] || "优先保人撤离、在安全位置断电并马上打电话报 119 和保卫处", tag: "护人断电快报险", delta: -18, optimal: true, fb: "人退到安全区域、总电一断，同时专业人员接上了警情。" },
        { text: "犹豫是不是太小题大做，先在旁边观望两分钟等没那么呛再说", tag: "站在边上等两分钟", delta: 14, fb: "火情往往就在犹豫的那几十秒内突然蹿高，错过最稳控的窗口。" },
        { text: item.riskyChoice || "顾不上太多，凑近去拔热插头、顺手接水泼或者回身拿财物", tag: "盲目扑救或拿东西", delta: 28, fb: "用错了扑救办法或者图财物折返，反而把小毛病闹成大伤害。" }
      ]
    },
    "网络安全": {
      badge: "网安提醒",
      intelTitle: "链接和账号信息",
      fields: (item) => [
        { id: "entry", label: "遇到入口", value: item.campusScene || "可疑网页或消息通知", tone: "warn" },
        { id: "lure", label: "紧急由头", value: item.hook || "声称账号受限或认证失败", tone: "warn" },
        { id: "clue1", label: "域名后缀", value: "待查看（核对浏览器地址栏主域）", tone: "muted", lockedUntilClue: "cc1" },
        { id: "clue2", label: "索要字段", value: "待查看（密码外要不要短信码等）", tone: "muted", lockedUntilClue: "cc2" },
        { id: "authority", label: "学校部门", value: item.authority || "学校网信办", tone: "safe" }
      ],
      clues: (item, signs) => [
        { id: "cc1", icon: "01", title: "核查网址主域名和发件后缀", summary: "别被高仿的校徽配色骗过去", verifyDetail: `看破点：${signs[0] || "表面写校内通知，实际域名或发件后缀完全不是 .edu.cn"}。`, riskDelta: -10, intelKey: "clue1", intelValue: "非学校官方合法域名后缀" },
        { id: "cc2", icon: "02", title: "看表单是不是多要私密字段", summary: "检查要填写的密码、验证码或卡号", verifyDetail: "正规校内门户登录不用另外套银行卡、短信验证码或密保问题。", riskDelta: -10, intelKey: "clue2", intelValue: "异常索要验证码或隐私凭据" },
        { id: "cc3", icon: "03", title: "绕开消息另开官网收藏夹核对", summary: "从自己熟知的官网主页查公告", verifyDetail: "只要退回自己收藏的正规官网进去查看，就能立刻拆穿假通知。", riskDelta: -8, intelKey: "lure", intelValue: "官网压根没有对应停用公告" }
      ],
      midPrompt: "选课或办事正急着，手底下还要点下去吗？",
      midOptions: (item, actions) => [
        { text: item.safeChoice || actions[0] || "叉掉陌生跳转网页，只走学校官方入口重查并把山寨网址报给网信办", tag: "走官网并顺手举报", delta: -18, optimal: true, fb: "半点多余隐私没漏出去，还顺手帮同学挡掉了后续钓鱼网页。" },
        { text: "关掉自己浏览器就不管了，群里谁问起也不提一嘴", tag: "关掉页面没提醒", delta: 10, fb: "你自己虽然躲开，但同学群收着同一份邮件的人很可能会信。" },
        { text: item.riskyChoice || "先拿平时常用账号密码甚至验证码试着填一下看看行不行", tag: "先填一遍试一下", delta: 28, fb: "只要把真凭据点提交了，钓鱼服务器秒收密码并立马盗发新垃圾信息。" }
      ]
    },
    "实验室安全": {
      badge: "实验合规",
      intelTitle: "实验台面情况",
      fields: (item) => [
        { id: "scene", label: "实验场景", value: item.campusScene || "实验操作与试剂收尾", tone: "warn" },
        { id: "risk", label: "潜在隐患", value: item.hook || "标识模糊或操作跳步", tone: "danger" },
        { id: "clue1", label: "台面试剂和签", value: "待查看（核清成分与标签是否完备）", tone: "muted", lockedUntilClue: "lc1" },
        { id: "clue2", label: "排风与防护", value: "待查看（是否在通风橱内规范操作）", tone: "muted", lockedUntilClue: "lc2" },
        { id: "authority", label: "安全责任", value: item.authority || "实验室安全负责老师", tone: "safe" }
      ],
      clues: (item, signs, actions) => [
        { id: "lc1", icon: "01", title: "查清楚未知液体或装置属性", summary: "别靠记忆或目测猜成分", verifyDetail: `暴露问题：${signs[0] || "物料标签缺失或者存在不相容相混风险"}。`, riskDelta: -10, intelKey: "clue1", intelValue: "成分存疑不能直接混放或倾倒" },
        { id: "lc2", icon: "02", title: "核对护目镜、通风和器材状态", summary: "看操作点有没有护具与排风", verifyDetail: `规范要求：${actions[0] || "先暂停操作放在合规通风安全位置"}。`, riskDelta: -10, intelKey: "clue2", intelValue: "先确保通风与基础隔离防护" },
        { id: "lc3", icon: "03", title: "查清疑问应该找谁拍板", summary: "找师兄还是实验室负责老师", verifyDetail: `拿不准怎么处理时，先单独密封写好说明，直接问负责老师或按守则执行。`, riskDelta: -8, intelKey: "risk", intelValue: "存疑即单存问老师，绝不试错" }
      ],
      midPrompt: "同组都急着收摊吃饭或者觉得少量没关系，接下来怎么选？",
      midOptions: (item, actions) => [
        { text: item.safeChoice || actions[0] || "先在通风区妥善停住操作、单独封装贴好标签并报知负责老师", tag: "先单独稳住问老师", delta: -18, optimal: true, fb: "宁可晚五分钟吃饭也没让试剂和未知废液出任何交叉意外。" },
        { text: "自己这组收干净不管，别人留在边上的模糊桶或乱摆器材随它去", tag: "只收自己不报旧患", delta: 12, fb: "公用实验台的糊桶或未归位隐患早晚伤到同室下次实验的人。" },
        { text: item.riskyChoice || "想着量少应该无害，倒进旧桶混一起或者直接水池冲掉下班", tag: "图省事盲混或冲掉", delta: 28, fb: "哪怕少量不相容溶液撞在一块儿照样喷溅冒烟、或者污染下水管网。" }
      ]
    },
    "交通安全": {
      badge: "校内出行",
      intelTitle: "路况与停放情况",
      fields: (item) => [
        { id: "scene", label: "出行路段", value: item.campusScene || "校园道路或充电停放点", tone: "warn" },
        { id: "issue", label: "隐患苗头", value: item.hook || "违规停放或夜间通行风险", tone: "warn" },
        { id: "clue1", label: "路面与视线", value: "待查看（湿滑、盲区或挡道情况）", tone: "muted", lockedUntilClue: "tc1" },
        { id: "clue2", label: "正规设施", value: "待查看（规范充电点与通道位置）", tone: "muted", lockedUntilClue: "tc2" },
        { id: "authority", label: "管理部门", value: item.authority || "校保卫处交通管理", tone: "safe" }
      ],
      clues: (item, signs, actions) => [
        { id: "tc1", icon: "01", title: "查周围视线和道路遮挡", summary: "留意拐弯盲区、积水或乱占门", verifyDetail: `现场情况：${signs[0] || "存在路口盲区、拉线绊人或者占用消防门情况"}。`, riskDelta: -10, intelKey: "clue1", intelValue: "确认盲区与通道阻碍隐患" },
        { id: "tc2", icon: "02", title: "核对安全合规的停放与速度", summary: "看清楚正规停放棚和校内限行", verifyDetail: `标准做法：${actions[0] || "停放合规车棚、控制速度并礼让行人"}。`, riskDelta: -10, intelKey: "clue2", intelValue: "明确应当走规范场地与限速" },
        { id: "tc3", icon: "03", title: "留意别把省事变成隐患", summary: "看看电池、耳机与超载风险", verifyDetail: "飞线、电池拎进楼道、戴着降噪快骑以及占用应急道都是校内最容易酿成重伤的习惯。", riskDelta: -8, intelKey: "issue", intelValue: "看清图省事背后的高代价" }
      ],
      midPrompt: "离目的地不远或者赶着早八上课，当下怎么做才算稳妥？",
      midOptions: (item, actions) => [
        { text: item.safeChoice || actions[0] || "宁愿慢半分钟多绕几步，遵守正规点停放充电并控速避让", tag: "多走几步按规范办", delta: -18, optimal: true, fb: "多了两三分钟脚程换来一路稳妥，也没给自己和楼下邻居留麻烦。" },
        { text: "自己稍微控制着点勉强凑合一回，“下次赶时间之前肯定注意”", tag: "心里有数凑合一次", delta: 12, fb: "一旦开一次“下不为例”的口子，坏习惯往往很快就成了常态。" },
        { text: item.riskyChoice || "赶时间直接飞线、超速逆行、戴耳塞抢路或者把电池抱进楼里", tag: "图快直接违规凑合", delta: 28, fb: "下雨天打滑加上抢行或者违规进楼充电，一秒钟就能出严重事故。" }
      ]
    },
    "治安安全": {
      badge: "治安防备",
      intelTitle: "周围环境状况",
      fields: (item) => [
        { id: "scene", label: "所在环境", value: item.campusScene || "校园公共往来路段", tone: "warn" },
        { id: "issue", label: "反常迹象", value: item.hook || "可疑人影或财产安全漏洞", tone: "warn" },
        { id: "clue1", label: "灯光与人群", value: "待查看（亮灯、监控和路人情况）", tone: "muted", lockedUntilClue: "sc1" },
        { id: "clue2", label: "最近去处", value: "待查看（值班室、商店和同伴位置）", tone: "muted", lockedUntilClue: "sc2" },
        { id: "authority", label: "求助途径", value: item.authority || "校保卫处 / 110", tone: "safe" }
      ],
      clues: (item, signs, actions) => [
        { id: "sc1", icon: "01", title: "环顾周围灯光、监控和路人", summary: "判断是不是已经偏往孤僻角落", verifyDetail: `风险点：${signs[0] || "周围比较背静暗淡，存在监控死角或反常人员活动"}。`, riskDelta: -10, intelKey: "clue1", intelValue: "须立刻远离孤暗路段向亮处走" },
        { id: "sc2", icon: "02", title: "找准离手边最近的安全值守点", summary: "看哪有保安室、便利店或亮灯楼厅", verifyDetail: `避险方向：${actions[0] || "先快步去明亮且有第三方工作人员在场的地方"}。`, riskDelta: -10, intelKey: "clue2", intelValue: "定准前方有人亮灯的落脚点" },
        { id: "sc3", icon: "03", title: "联系接应并留心对方的特征", summary: "尽量语音拨号别只埋头敲文字", verifyDetail: `进入安全处前保持电话通畅，必要时直接联系 ${item.authority || "校园保卫处或 110"} 并记住特征。`, riskDelta: -8, intelKey: "issue", intelValue: "准备好随时求救且不再落单" }
      ],
      midPrompt: "心里已经隐约感到别扭或者不太对劲，这会儿怎么选？",
      midOptions: (item, actions) => [
        { text: item.safeChoice || actions[0] || "信自己直觉别嫌尴尬，往有人灯亮的值班点走并打电话叫人", tag: "走亮处并直接叫人", delta: -18, optimal: true, fb: "没顾面子也没抄偏僻近路，直接稳稳避开了单独自处的危险。" },
        { text: "担心万一自己大惊小怪太丢人，放慢步子站在原处多看看动静", tag: "怕太敏感站在原处", delta: 12, fb: "犹豫观望反倒白白浪费拉开安全距离的宝贵几十秒。" },
        { text: item.riskyChoice || "按原定暗近路继续走，甚至戴着降噪耳机直接拐进无人的楼门洞", tag: "硬往暗处近道钻", delta: 28, fb: "走进无监控的僻静区域且屏蔽了环境声音，外部人想帮你都来不及。" }
      ]
    }
  };

  function buildSmartScript(caseItem) {
    const item = caseItem || {};
    const type = item.safetyType || "消防安全";
    const tmpl = DOMAIN_TEMPLATES[type] || DOMAIN_TEMPLATES["消防安全"];
    const signs = Array.isArray(item.warningSigns) && item.warningSigns.length >= 3
      ? item.warningSigns
      : ["出现可疑反常迹象", "被催促或不想添麻烦", "没及时核实官方消息", "缺少后续报修通报"];
    const actions = Array.isArray(item.safeActions) && item.safeActions.length >= 3
      ? item.safeActions
      : ["先停住当前动作", "人员撤往安全位置", "联系校方核实处理", "留下清晰信息报备"];
    const actor = item.actor || "身边同学";
    const authority = item.authority || "学校保卫处";
    const clues = tmpl.clues(item, signs, actions);
    const midChoices = tmpl.midOptions(item, actions);

    return {
      duration: "3 分钟",
      difficulty: 2,
      roles: {
        experiencer: {
          meterLabel: "当前风险",
          initialMeter: 35,
          meterTone: "risk",
          intelPanel: {
            title: tmpl.intelTitle,
            badge: tmpl.badge,
            actorName: actor,
            actorRole: `${type} · ${item.campusScene || "校园常见场景"}`,
            fields: tmpl.fields(item)
          },
          start: "act1_intro",
          nodes: {
            act1_intro: {
              act: 1, actTitle: "第一幕 · 遇上状况", type: "decision",
              lines: [
                { speaker: "现场情况", text: item.hook || "你碰上了一件看起来平常、却隐藏着漏洞的校园状况。", kind: "system" },
                { speaker: actor, text: item.firstLure || "应该就这点事没多大问题，按平时的习惯顺手办完得了。", kind: "other" }
              ],
              prompt: "状况刚刚冒出苗头，看起来还不大，你打算先怎么处置？",
              choices: [
                { id: "sm1_stop", text: item.safeChoice || actions[0], tag: "先停下来看看", riskDelta: -10, isOptimal: true, feedback: "没顺手糊弄过去，先定下心看看周围还有哪些隐患细节。", next: "act2_clue" },
                { id: "sm1_wait", text: `稍微留了个神，停步仔细再看一眼「${signs[0] || "旁边异常"}」`, tag: "停步先看一眼", riskDelta: 10, feedback: "还没来得及细瞧，周围情况变化比预想的快了不少。", next: "act2_clue" },
                { id: "sm1_risk", text: item.riskyChoice || "按平时习惯顺手应付过去再说，应该出不了大岔子", tag: "图快顺手应付", riskDelta: 22, feedback: item.escalation || "因为没把头一眼看见的异常放在心上，问题接着往上升级了。", next: "act2_clue" }
              ]
            },
            act2_clue: {
              act: 2, actTitle: "第二幕 · 看看现场", type: "clue_check",
              title: `核对「${item.campusScene || type}」的几处情况`,
              prompt: "点开下方卡片确认现场细节（至少查 2 项再接着决定）：",
              lines: [{ speaker: "现场情况", text: item.escalation || "事情正在往下一步变化，把手里这些情况核对清楚比较稳。", kind: "system" }],
              clues, next: "act2_pressure"
            },
            act2_pressure: {
              act: 2, actTitle: "第二幕 · 现场处置", type: "decision", timedSeconds: 20, timeoutChoiceIndex: 1,
              lines: [{ speaker: "现场情况", text: item.pressure || "时间正赶或者旁边人在不停催促，容不得拖太久。", kind: "alert" }],
              prompt: tmpl.midPrompt,
              choices: [
                { id: "sm2_opt0", text: midChoices[0].text, tag: midChoices[0].tag, riskDelta: midChoices[0].delta, isOptimal: true, feedback: midChoices[0].fb, next: "act3_final" },
                { id: "sm2_opt1", text: midChoices[1].text, tag: midChoices[1].tag, riskDelta: midChoices[1].delta, feedback: midChoices[1].fb, next: "act3_final" },
                { id: "sm2_opt2", text: midChoices[2].text, tag: midChoices[2].tag, riskDelta: midChoices[2].delta, feedback: midChoices[2].fb, next: "act3_final" }
              ]
            },
            act3_final: {
              act: 3, actTitle: "第三幕 · 后续收尾", type: "decision", timedSeconds: 20, timeoutChoiceIndex: 1,
              lines: [{ speaker: authority, text: "已收到消息，请先核实一下现场安全状态，看还有没有连带着的隐患要处理。", kind: "system" }],
              prompt: `最后收尾这一步，如何配合 ${authority} 顺便提醒身边的同学？`,
              choices: [
                { id: "sm3_perfect", text: `说清楚地址与问题现象，落实「${actions[1] || "规范收尾"}」并顺手提醒同屋同学防着点`, tag: "写清地址报备收尾", riskDelta: -18, isOptimal: true, feedback: `与 ${authority} 配合很快把公共安全漏洞补齐，同屋朋友也留了个心眼。`, next: "safe_perfect" },
                { id: "sm3_delay", text: "看自己这边没出大事了就各自散开，没再往专业部门报一声，也没提个醒", tag: "自己没事就算了", riskDelta: 10, feedback: "个人虽然没直接受损，但留在角落里的隐患过两天还会让别人踩中。", next: "warning_delayed" },
                { id: "sm3_danger", text: `还是存着侥幸放任「${signs[1] || "老问题"}」不管，照着老办法继续下去`, tag: "放任继续下去", riskDelta: 30, feedback: "连续几步图省事凑合，最后终于酿出了实在的麻烦和损失。", next: "danger_incident" }
              ]
            }
          },
          endings: {
            safe_perfect: { grade: "S", outcome: "safe", badge: "处置稳妥", title: `没踩进惯性陷阱，妥善解决「${item.campusScene || item.title}」`, summary: `你在最初没轻信省事做法，查明了具体细节并在紧迫压力下守住规矩，顺手把事通报给 ${authority}。`, review: `看似普通的小状况下面，往往叠着 ${signs.slice(0, 3).join("、")} 这些容易被忽略的细节。`, advice: actions.slice(0, 4), keyActions: actions.slice(0, 4) },
            warning_delayed: { grade: "B", outcome: "warning", badge: "留有隐患", title: "勉强没受大损伤，不过中间或收尾还差一点", summary: "眼前的损失挡住了，但前面稍微犹豫漏查或者忘了通报留底，以后容易再出现类似漏洞。", review: "不只要自己没亏，把隐患报出去才不会连累下一个同学踩坑。", advice: actions.slice(0, 3), keyActions: actions.slice(0, 3) },
            danger_incident: { grade: "C", outcome: "danger", badge: "酿成险情", title: "放过早期异常，一步步惹出实际风险", summary: "觉得大概问题不大而按险招往下做，结果让本来一两分钟能拦下的事变得难以收拾。", review: `回头对照：这些信号其实在一开始就摆着——${signs.slice(0, 3).join("、")}。`, advice: actions.slice(0, 4), keyActions: signs.slice(0, 3) }
          }
        },
        helper: {
          meterLabel: "同伴配合度", initialMeter: 50, meterTone: "trust",
          intelPanel: {
            title: "同伴沟通情况", badge: "身边劝阻", actorName: actor, actorRole: "犯了糊涂的同伴",
            fields: [
              { id: "mood", label: "现在心态", value: item.pressure || "太急或者太大意，不太听得进去", tone: "warn" },
              { id: "risk", label: "眼前隐患", value: signs[0] || "隐患已经在放大", tone: "danger" },
              { id: "verify", label: "一起核对", value: "待带他看看实在的证据", tone: "muted", lockedUntilClue: "sh1" },
              { id: "authority", label: "校园途径", value: authority, tone: "safe" }
            ]
          },
          start: "act1_approach",
          nodes: {
            act1_approach: {
              act: 1, actTitle: "第一幕 · 怎么开口", type: "decision",
              lines: [
                { speaker: actor, text: item.firstLure || item.hook || "没事儿的，按我平常做法顺手搞定就行啦！", kind: "other" },
                { speaker: "现场情况", text: `你凑在边上看清了「${signs.slice(0, 2).join("、")}」，但对方这会儿脾气有点倔，不愿别人拦着。`, kind: "system" }
              ],
              prompt: `面对有点上头或者着急的 ${actor}，你开口怎么留住他？`,
              choices: [
                { id: "smh1_good", text: "“急着忙完我懂，但你看那处细节挺怪的，给我十秒咱们一起看眼行不？”", tag: "顺着搭话留住他", riskDelta: 24, isOptimal: true, feedback: `${actor} 见你不是上来挑毛病指责，愿意停半步听你说一说。`, next: "act2_clue" },
                { id: "smh1_plain", text: "“最近学校正好才发了注意这类事的通知，要不你停下来想想？”", tag: "搬学校规定提醒", riskDelta: 4, feedback: `${actor} 嘴上有点嘀咕太较真，但还是停下脚步瞧了一眼里边情况。`, next: "act2_clue" },
                { id: "smh1_bad", text: item.wrongHelp || "张口先骂他糊涂笨蛋，或者随声附和说“快点搞定别让人看见”", tag: "责怪或者附和", riskDelta: -26, feedback: "一句硬顶让人立刻起逆反心理，或者跟着凑合差点真促成出错，好在及时打住了。", next: "act2_clue" }
              ]
            },
            act2_clue: {
              act: 2, actTitle: "第二幕 · 一起查明", type: "clue_check",
              title: "带着同伴亲眼看清这几件事", prompt: "不用干巴巴讲道理，一起点开看实在情况（至少核对 2 项）：",
              lines: [{ speaker: "现场情况", text: "让同伴亲眼盯着摆出来的毛病看，比硬拽着他管用。", kind: "system" }],
              clues: [
                { id: "sh1", icon: "01", title: "指明眼下就能摸到看到的问题", summary: `摆出「${signs[0] || "早期异常"}」`, verifyDetail: `${actor} 一看确实存在着「${signs[0] || "明显漏洞"}」，嚣张气势一下低了下来。`, riskDelta: 12, intelKey: "verify", intelValue: "带对方认出了头一处破绽" },
                { id: "sh2", icon: "02", title: "说明再不管后果有多麻烦", summary: `聊清「${signs[1] || "后续严重影响"}」`, verifyDetail: `弄明白「${item.escalation || "再往下拖会有什么后果"}」以后，他总算不再坚持硬闯。`, riskDelta: 10, intelKey: "risk", intelValue: "明白了后面隐患严重性" },
                { id: "sh3", icon: "03", title: "给一个顺手能落地的安全替代招", summary: `借助 ${authority}`, verifyDetail: `告诉他只需先「${actions[0] || "稳妥收住或绕走规范途径"}」，不用多吃大亏。`, riskDelta: 10, intelKey: "mood", intelValue: "终于点头同意一块按规矩办" }
              ],
              next: "act3_action"
            },
            act3_action: {
              act: 3, actTitle: "第三幕 · 陪着收尾", type: "decision", timedSeconds: 20, timeoutChoiceIndex: 1,
              lines: [{ speaker: actor, text: "行行行听你的算我差点糊涂！那咱们现在接着一起怎么收尾最好？", kind: "other" }],
              prompt: "同伴点头愿意改了，你怎么陪着他把尾巴彻底处理干净？",
              choices: [
                { id: "smh3_full", text: item.helperAction || `陪着做完「${actions[0]}」，顺带向 ${authority} 报一句提醒大家`, tag: "陪着处理顺便上报", riskDelta: 20, isOptimal: true, feedback: `陪他踏实把活收干净了，${authority} 也收到了准确信息清走了余患。`, next: "helper_perfect" },
                { id: "smh3_half", text: "听见他嘴上答应不弄了就先走开，没盯着真把隐患移走或联系部门", tag: "嘴说好自己先走", riskDelta: -6, feedback: "这一趟虽没马上出错，只是缺乏人陪着盯着到底，留着尾巴没清干净。", next: "helper_partial" },
                { id: "smh3_fail", text: "看他消停下来就去忙自己的，或者嫌费劲劝他先随便糊弄收工", tag: "半途撒手不管", riskDelta: -26, feedback: "缺少有人帮忙稳住最后一环，当事人很快又在压力下回到了错办法。", next: "helper_failed" }
              ]
            }
          },
          endings: {
            helper_perfect: { grade: "S", outcome: "safe", badge: "帮到位了", title: "没伤和气，陪同伴顺顺当当收干净", summary: `你先缓住对方的抵触情绪，用实在证据讲明白，还一路陪着 ${actor} 办完规范处理并通报给 ${authority}。`, review: "劝住身边人的要领是：不骂人、只指明眼见的问题、再顺手帮搭一把把正事干完。", advice: [item.helperAction || actions[0], ...actions.slice(1, 3)], keyActions: actions.slice(0, 4) },
            helper_partial: { grade: "B", outcome: "warning", badge: "帮了一半", title: "当时拦住了人，收尾还是差了点", summary: "劝阻没白费，但前面沟通太硬或者后边没有看着办完登记报修，隐患没算除净。", review: "既然都开口管了，陪着把那一步正事做完最安心。", advice: actions.slice(0, 3), keyActions: actions.slice(0, 3) },
            helper_failed: { grade: "C", outcome: "danger", badge: "没劝下来", title: "顶起牛来或早早离开，问题照旧发生", summary: "一味责骂逼出对方叛逆心理，或者没收干净就走开让对方走老路。", review: "真顶起牛来很容易变成面子之争，越吵对方越死扛到底。", advice: ["放缓语气拿实际细节说服", "真劝不动时立刻找老师或者保卫帮忙"], keyActions: ["避免硬骂", "陪着收净尾巴"] }
          }
        },
        observer: {
          meterLabel: "判断准确度", initialMeter: 0, meterTone: "insight",
          intelPanel: {
            title: "事件记录卡片", badge: "事后全貌", actorName: "案例记录", actorRole: `${type} · 事后复盘`,
            fields: [
              { id: "source", label: "资料来源", value: item.sourceName || "校园安全案例记录", tone: "neutral" },
              { id: "type", label: "涉及场景", value: `${type} · ${item.campusScene || "常见场景"}`, tone: "warn" },
              { id: "goal", label: "复盘重点", value: "挑出 3 处异常与最好打断时机", tone: "safe" }
            ]
          },
          stage1ClueHunt: {
            title: "第一步 · 挑出事件里的异常细节", instruction: "下面是事后梳理的事件经过，点击挑出真正让事情往坏处走的 3 个危险苗头：",
            logs: [
              { id: "sl1", time: "T+00", speaker: "事件起初", text: item.hook || "事情从一件看似稀松平常的校园小举动开始。", isRedFlag: false, reason: "只是刚开头的日常背景，真正的危险节点在后面的大意和异常里。" },
              { id: "sl2", time: "T+02", speaker: "现场细节", text: `露出了「${signs[0] || "早期异常"}」，当事人觉得「${item.firstLure || "只是一件无伤大雅的小毛病"}」。`, isRedFlag: true, reason: `最早的危险征兆（${signs[0] || "异常表现"}）加上侥幸心情，是事情变糟的第一步。` },
              { id: "sl3", time: "T+05", speaker: "后续变化", text: `情况加重出现「${signs[1] || "更明显的风险表现"}」：${item.escalation || "隐患已经开始漫开"}。`, isRedFlag: true, reason: "没在刚露头时收住，导致多重隐患越叠越高。" },
              { id: "sl4", time: "T+06", speaker: "环境记录", text: "当日校园其余区域授课与日常同学往来均正常。", isRedFlag: false, reason: "正常日常记录，不算造成出事的导火索。" },
              { id: "sl5", time: "T+08", speaker: "当事人自述", text: `在「${item.pressure || "赶时间或急躁压力"}」下准备做「${item.riskyChoice || signs[2] || "高风险省事做法"}」。`, isRedFlag: true, reason: "带着压力做错决定，往往直接引发真正的人员受损或财产事故。" }
            ]
          },
          stage2Intervention: {
            title: "第二步 · 选出代价最低的打断时机", instruction: "回头看，哪个点踩下刹车既不费力又没有大损失？",
            nodes: [
              { id: "sn1", label: `刚看见「${signs[0] || "头一处异常"}」就先停下查清再办`, desc: "还没滚成大雪球，一两分钟就能顺当解决。", isBest: true, feedback: "正是这里。所有隐患在冒出第一个小信号时踩刹车，成本几乎为零。" },
              { id: "sn2", label: `等出现「${signs[1] || "问题变大"}」甚至有人受损边际再补救`, desc: "虽然最后还有救，但人已经担了很大压力和隐患。", isBest: false, feedback: "走到这一步已经处于被动抢救，远不如刚露苗头时就停。" },
              { id: "sn3", label: "出了明确伤害或大损失以后再来善后检讨", desc: "伤害已成定局，只能走后续追责和赔损。", isBest: false, feedback: "这时候只能收拾残局，已经错过了防范意义。" }
            ]
          },
          stage3ReportCheck: {
            title: "第三步 · 上报及处理必须顾全哪 4 项", instruction: `联系 ${authority} 或做后续复盘时，选出下面 4 项最重要的信息：`,
            options: [
              { id: "sr1", text: "精确写明事发时间、哪栋楼哪个房间或具体路口位置", required: true, feedback: "保证接手老师或者巡逻人员第一时间精准找对地方。" },
              { id: "sr2", text: `说清楚具体异常状况（比如：${signs[0] || "明显危险状态"}）`, required: true, feedback: "提前判断有多严重、该带哪些专业道具过去。" },
              { id: "sr3", text: `交代眼下已经采取的措施（比如：${actions[0] || "撤出、断电、截屏留证"}）`, required: true, feedback: "方便判断现场眼下算不算稳住了。" },
              { id: "sr4", text: "留下联系得上的电话与人员清点情况方便核实引导", required: true, feedback: "确保后续沟通不卡壳、第一时间核实确认。" },
              { id: "sr5", text: "先拿个人手机发朋友圈或校友群求关注避雷，过半天看热闹结束再联系官方", required: false, feedback: "光发群讨论既不能及时止损，还容易把现场细节弄偏惹乱。" },
              { id: "sr6", text: "觉得事不算大怕被批评，先把现场东西收掉抹掉痕迹装没发生", required: false, feedback: "掩盖现场或删记录会让真正的漏洞继续潜伏，甚至耽误后续核查。" }
            ]
          },
          endings: {
            observer_excellent: { grade: "S", outcome: "safe", badge: "复盘到位", title: `把「${item.campusScene || item.title}」的隐患链理通透了`, summary: "你认准了最开始的小苗头、图快压力下的错决策，也记牢了最省力的停手点与完整上报内容。", review: "从局外视角把一件事怎么变坏的看透了，轮到自己碰到时就很少会发慌走错。", advice: actions.slice(0, 4), keyActions: actions.slice(0, 4) },
            observer_good: { grade: "A", outcome: "safe", badge: "完成复盘", title: "理清了这起案例的核心注意事项", summary: "已经看懂什么苗头该立刻喊停、联系相关部门时得讲清哪些干货信息。", review: "养成“发现第一点不对先慢三秒核实”的习惯就很受用。", advice: actions.slice(0, 3), keyActions: actions.slice(0, 3) }
          }
        }
      }
    };
  }

  function getScriptForCase(caseItem) {
    const item = caseItem || {};
    const rich = RICH_SCRIPTS[item.id];
    const base = rich ? JSON.parse(JSON.stringify(rich)) : buildSmartScript(item);
    return {
      id: item.id || "unknown-case",
      title: item.title || item.campusScene || "校园安全情景",
      subtitle: item.subtitle || item.campusScene || "校园案例适配",
      safetyType: item.safetyType || "校园安全",
      campusScene: item.campusScene || "常见场景",
      hook: item.hook || "基于南开校园真实安全案例整理。",
      sourceName: item.sourceName || "南开校园安全案例库",
      sourceDate: item.sourceDate || "",
      desensitization: item.desensitization || "已完成隐私与个人敏感信息脱敏。",
      coverUrl: resolveCoverUrl(item),
      duration: base.duration || "3 分钟",
      difficulty: base.difficulty || 2,
      roles: base.roles
    };
  }

  const api = {
    RICH_SCRIPTS,
    resolveCoverUrl,
    buildSmartScript,
    getScriptForCase
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.NKScenarioScripts = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
