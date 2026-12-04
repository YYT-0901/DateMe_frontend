import { ApiError } from '../api/client'
import { maxPasswordBytes, minRegistrationPasswordLength } from './forms'

export const invalidPasswordMessage = `密码至少 ${minRegistrationPasswordLength} 个字符，且不能超过 ${maxPasswordBytes} 字节。`

export const zones = [
  ['Asia/Shanghai', '中国 · 上海'],
  ['Asia/Kuala_Lumpur', '马来西亚 · 吉隆坡'],
  ['Asia/Tokyo', '日本 · 东京'],
  ['Europe/London', '英国 · 伦敦'],
] as const

export const statusLabels: Record<string, string> = {
  pending: '待确认',
  confirmed: '已确认',
  rejected: '已拒绝',
  withdrawn: '已撤回',
  cancelled: '已取消',
  expired: '已失效',
  approved: '已同意',
  accepted: '已接受',
}

const errorLabels: Record<string, string> = {
  assistant_stream_interrupted: '回复连接已中断，请稍后重试。未确认的操作不会执行。',
  assistant_not_configured: '日历精灵尚未连接 AI 服务，请管理员在后端 .env 配置 AI_API_KEY、AI_BASE_URL 和 AI_MODEL 后重启。',
  assistant_unavailable: 'AI 服务暂时无法连接，请稍后重试，或请管理员检查服务配置和额度。',
  assistant_invalid_response: 'AI 返回的内容暂时无法处理，请换一种说法再试。',
  assistant_tool_limit: '这次查询步骤较多，请缩小日期范围或一次只处理一件事。',
  assistant_action_expired: '操作卡片已过期或无效，请重新告诉精灵要做什么。',
  unauthenticated: '登录已过期，请重新登录。',
  backend_unavailable: '服务暂时不可用，请稍后重试。',
  network_error: '连接暂时中断。请刷新查看最新结果，再安全重试。',
  invalid_response: '服务暂时无法响应，请稍后重试。',
  csrf_failed: '页面会话已更新，请刷新后重新提交。',
  invalid_credentials: '邮箱或密码不正确，请检查后重试。',
  oauth_cancelled: '已取消第三方登录。',
  oauth_email_unverified: '第三方账号没有提供已验证邮箱，无法用于登录。',
  oauth_email_verification_required: 'Google 无法确认你目前拥有这个邮箱，请改用邮箱验证码登录或注册。',
  oauth_failed: '第三方登录验证失败，请重新发起登录。',
  oauth_identity_conflict: '这个 DateMe 账号已绑定该登录服务的另一个身份。',
  oauth_registration_expired: '注册验证已过期，请返回并重新使用第三方账号继续。',
  oauth_unavailable: '第三方登录服务暂时不可用，请稍后重试或使用邮箱登录。',
  invalid_code: '验证码无效或已过期，请检查邮箱或重新获取。',
  code_invalid: '验证码无效或已过期，请重新获取。',
  account_exists: '这个邮箱已注册，可以直接登录。',
  invalid_name: '请检查昵称是否为空或过长。',
  user_not_found: '没有找到使用这个邮箱注册的好友。',
  invalid_email: '请输入有效的邮箱地址。',
  invalid_password: invalidPasswordMessage,
  rate_limited: '操作过于频繁，请稍后重试。',
  invalid_request: '请检查填写的内容后再试。',
  invalid_text: '请检查填写的内容长度。',
  invalid_timezone: '请选择有效的地区和时区。',
  invalid_visibility: '请检查所选的活动可见性。',
  invalid_time: '请选择有效的日期和起止时间。',
  invalid_range: '结束时间必须晚于开始时间。',
  whole_hours_required: '请选择正整数小时的时长。',
  invalid_local_time: '该地区不存在这个当地时间，请换一个时间。',
  ambiguous_local_time: '该当地时间存在夏令时歧义，请换一个时间。',
  invalid_duration: '请输入有效的正整数小时。',
  past_time: '请选择尚未开始的时间。',
  activity_started: '活动已经开始或已过去，无法执行这项操作。',
  time_conflict: '你或对方在这个时段已有活动，请重新选择。',
  duplicate_request: '你已提交过相同预约，请刷新查看原请求。',
  not_available: '对方未开放完整的这个时段，请换一个时间。',
  friendship_required: '需要先接受好友邀请，才能互相预约。',
  already_friends: '你们已经是好友了。',
  invitation_pending: '你们已有待确认邀请，请先处理现有邀请。',
  cannot_invite_self: '不能邀请自己。',
  proposal_pending: '已有一条待处理申请，请先处理现有申请。',
  stale_version: '原预约已更新，请基于最新版本重新申请。',
  state_changed: '记录状态已经变化，请刷新后查看最新结果。',
  idempotency_conflict: '这次提交的内容已变更，请重新打开表单。',
  mail_not_retryable: '这封邮件当前无需重试。',
  forbidden: '你没有执行这项操作的权限。',
  not_found: '记录不存在，或你没有访问权限。',
  invalid_scope: '请选择至少一项有效权限。',
  invalid_token_settings: '请检查名称、有效期和确认选项。',
  token_limit: '最多保留 10 个有效令牌，请先撤销不用的令牌。',
  secure_transport_required: 'AI 接入需要通过已配置的 HTTPS 地址或本机开发地址访问。',
}

export class InputError extends Error {}

export function errorMessage(error: unknown) {
  if (error instanceof InputError) return error.message
  if (error instanceof ApiError && Object.hasOwn(errorLabels, error.code)) return errorLabels[error.code]
  return '暂时无法完成这项操作，请刷新后再试。'
}
