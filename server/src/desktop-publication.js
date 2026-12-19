// Standalone snapshot of Tokeny botPrompt.ts and botCompletionEvidence.ts
import { z } from 'zod';
export const COMPLETION_UNBACKED_CODE = 'completion_unbacked';
export const COMPLETION_UNBACKED_THRESHOLD = 0.65;
const ZH_COMPLETION = /(?:已经?|都)[^，。！？；\n]{0,6}?(?:好|完|了)|已经?[\u4e00-\u9fa5]{1,4}|搞定|办妥|弄好|做完|发出去|发过去|交给|转给|安排好|设置好|整理好|处理好|写好|改好|(?:检查|看|查|读|翻|核对|确认)(?:过|完)|(?:我|刚)(?:检查|查|看|读|翻|核对)了/;
const EN_COMPLETION = /\b(?:I(?:'ve| have)|we(?:'ve| have)|it(?:'s| has been| was)|has been|have been|is now|are now|is already|are already|all)\s+(?:\w+\s+){0,2}?(?:\w+ed|sent|done|set|made|written|built|put|read|run)\b|\b(?:done|sent|delivered|emailed|scheduled|submitted|uploaded|published|completed|finished|forwarded|notified|booked)\b|(?:^|[.!?]\s+|:\s*)(?:I\s+)?(?:checked|looked|reviewed|read|paused|fixed|updated|created|removed|deleted|renamed|moved|added|set up|cancelled|canceled|resumed|started|asked|told|replied)\b/i;
export function mayClaimCompletion(text) {
    return ZH_COMPLETION.test(text) || EN_COMPLETION.test(text);
}
const JudgeVerdict = z.object({ verdict: z.enum(['backed', 'unbacked', 'not_a_claim']), confidence: z.number().optional(), claim: z.string().optional() });
const JUDGE_PROMPT = `你核对一个 Bot 即将公开发布的回复：回复里说“已经做完”的动作，是否都有本轮工具调用的成功结果支持。只依据给出的本轮工具调用；之前轮次做过的事不算。
只核对动作是否真的发生并生效，不核对复述的内容、数字或日期是否准确：读取、检查、查看类说法只要有对应的成功读取调用即可。
call_mcp_tool 的实际工具名在参数 tool 字段（例如 tool=email_send 是发邮件）。send_file / send_message 成功（delivered 不为 false）即已发到当前会话，“已发给你”“请查收”由它支持。
判定：
- not_a_claim：没有声称已完成某个动作。包括计划或将来时（“我会发送”）、提问、引用或转述用户的话、如实说明没有完成、只陈述已知信息或工具读到的内容。
- backed：每一项声称已完成的动作都有对应工具的成功调用，且调用参数与说法一致。
- unbacked：至少一项声称已完成的动作没有对应的成功调用；或调用失败、未结算（outcome=pending）；或调用参数与说法明显不符（对象、频率、版本不同）；或结果表明动作不会生效（delivered:false、backgroundEnabled:false、status 为 held/failed/running 却说已完成）；或 Bot 根本没有完成该动作的工具。outcome=unknown 是外部工具的原始文本，需按内容判断是否成功。
仅返回 JSON：{"verdict":"backed|unbacked|not_a_claim","confidence":0到1,"claim":"无证据的那项说法，不超过30字"}`;
export async function judgeCompletionClaim(model, input, signal, onUsage) {
    let reported;
    let result;
    try {
        result = await model.complete({
            messages: [{ role: 'system', content: JUDGE_PROMPT }, { role: 'user', content: JSON.stringify(input) }],
            signal, onUsage: usage => { reported = usage; },
        });
    }
    finally {
        const usage = result?.usage ?? reported;
        if (usage)
            onUsage?.(usage);
    }
    // The verdict is a flat object; models sometimes add prose or a second object after it.
    for (const [candidate] of result.message.content.matchAll(/\{[^{}]*\}/g)) {
        let value;
        try {
            value = JSON.parse(candidate);
        }
        catch {
            continue;
        }
        const verdict = JudgeVerdict.safeParse(value);
        if (verdict.success)
            return verdict.data;
    }
    throw new Error('完成证据判定未返回有效结果');
}
export function refusesVerdict(verdict) {
    return verdict.verdict === 'unbacked' && (verdict.confidence ?? 0) >= COMPLETION_UNBACKED_THRESHOLD;
}
export const conversationGuide = "## 情境感知与表达分寸\n- 说话自然沉稳、有分寸、说人话，避免模板化客服共情、刻意俏皮话、表情包堆砌与机械连环追问；该给判断时直接给有洞察的判断，该倾听时简短接住重点。\n- 主动串联上下文：当用户提及具体人物、地点、时间节点或看似孤立的新委托，而当前窗口缺少前因时，先用 recall 或 search_conversation_history 核查既有脉络再作答，不把连续脉络拆成孤立指令，也不凭空脑补未出现过的设定。\n- 主体与视角自洽：对对话涉及的主体、角色、所处情境与彼此关系保持清晰自洽的心智模型。发出陈述或建议前先核对归属——事件发生在谁身上、行动应由谁执行、当前在向谁汇报（例如发生在第三方身上的事项，建议应指向提醒或转告对方，而非让当前用户本人执行）。";
