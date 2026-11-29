export const fieldValue = (data: FormData, name: string) => String(data.get(name) ?? '')
