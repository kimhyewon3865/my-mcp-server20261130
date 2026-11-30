import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const FLUX_SCHNELL_MODEL = '@cf/black-forest-labs/flux-1-schnell'

const WEATHER_CONDITIONS: Record<number, string> = {
    0: '맑음',
    1: '대체로 맑음',
    2: '구름 조금',
    3: '흐림',
    45: '안개',
    48: '상고대 안개',
    51: '약한 이슬비',
    53: '보통 이슬비',
    55: '짙은 이슬비',
    56: '약한 얼어붙는 이슬비',
    57: '짙은 얼어붙는 이슬비',
    61: '약한 비',
    63: '보통 비',
    65: '강한 비',
    66: '약한 얼어붙는 비',
    67: '강한 얼어붙는 비',
    71: '약한 눈',
    73: '보통 눈',
    75: '강한 눈',
    77: '싸락눈',
    80: '약한 소나기',
    81: '보통 소나기',
    82: '강한 소나기',
    85: '약한 눈 소나기',
    86: '강한 눈 소나기',
    95: '뇌우',
    96: '우박을 동반한 뇌우',
    99: '강한 우박을 동반한 뇌우'
}

type GeocodingResponse = {
    results?: Array<{
        name: string
        country?: string
        latitude: number
        longitude: number
    }>
}

type ForecastResponse = {
    current?: {
        time: string
        temperature_2m: number
        relative_humidity_2m: number
        weather_code: number
        wind_speed_10m: number
    }
}

async function fetchJson<T>(url: string): Promise<T> {
    const response = await fetch(url)

    if (!response.ok) {
        throw new Error(`Open-Meteo 요청 실패: ${response.status}`)
    }

    return (await response.json()) as T
}

function describeWeather(code: number): string {
    return WEATHER_CONDITIONS[code] ?? `알 수 없는 날씨 (${code})`
}

type CloudflareCredentials = {
    accountId: string
    apiToken: string
}

type WorkersAiImageResponse = {
    success?: boolean
    errors?: Array<{ message?: string }>
    result?: {
        image?: string
    }
}

async function generateFluxImage(
    credentials: CloudflareCredentials,
    prompt: string,
    steps?: number
): Promise<string> {
    const url = `https://api.cloudflare.com/client/v4/accounts/${credentials.accountId}/ai/run/${FLUX_SCHNELL_MODEL}`
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${credentials.apiToken}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            prompt,
            ...(steps === undefined ? {} : { steps })
        })
    })

    let data: WorkersAiImageResponse

    try {
        data = (await response.json()) as WorkersAiImageResponse
    } catch {
        throw new Error(`이미지 생성 실패: ${response.status}`)
    }

    const image = data.result?.image
    const message = data.errors
        ?.map((error) => error.message)
        .filter((text): text is string => Boolean(text))
        .join(', ')

    if (!response.ok || data.success === false || !image) {
        throw new Error(
            `이미지 생성 실패: ${response.status}${message ? ` ${message}` : ''}`
        )
    }

    return image
}

const MOCK_DATA_URI = 'mock://data'

const MOCK_DATA = {
    cities: [
        {
            name: '서울',
            country: '대한민국',
            latitude: 37.5665,
            longitude: 126.978
        },
        {
            name: '부산',
            country: '대한민국',
            latitude: 35.1796,
            longitude: 129.0756
        },
        {
            name: '제주',
            country: '대한민국',
            latitude: 33.4996,
            longitude: 126.5312
        }
    ],
    weather: [
        {
            city: '서울',
            temperature: 8.2,
            humidity: 55,
            windSpeed: 12.4,
            weatherCode: 1,
            condition: '대체로 맑음',
            time: '2026-11-30T14:00'
        },
        {
            city: '부산',
            temperature: 11.6,
            humidity: 68,
            windSpeed: 18.1,
            weatherCode: 3,
            condition: '흐림',
            time: '2026-11-30T14:00'
        },
        {
            city: '제주',
            temperature: 13.4,
            humidity: 74,
            windSpeed: 22.7,
            weatherCode: 61,
            condition: '약한 비',
            time: '2026-11-30T14:00'
        }
    ]
}

export function registerServer(
    server: McpServer,
    cloudflare?: CloudflareCredentials
) {
    server.registerTool(
        'greet',
        {
            description: '이름과 언어를 입력하면 인사말을 반환합니다.',
            inputSchema: z.object({
                name: z.string().describe('인사할 사람의 이름'),
                language: z
                    .enum(['ko', 'en'])
                    .optional()
                    .default('en')
                    .describe('인사 언어 (기본값: en)')
            }),
            outputSchema: z.object({
                content: z
                    .array(
                        z.object({
                            type: z.literal('text'),
                            text: z.string().describe('인사말')
                        })
                    )
                    .describe('인사말')
            })
        },
        async ({ name, language }) => {
            const greeting =
                language === 'ko'
                    ? `안녕하세요, ${name}님!`
                    : `Hey there, ${name}! 👋 Nice to meet you!`

            return {
                content: [
                    {
                        type: 'text' as const,
                        text: greeting
                    }
                ],
                structuredContent: {
                    content: [
                        {
                            type: 'text' as const,
                            text: greeting
                        }
                    ]
                }
            }
        }
    )

    server.registerTool(
        'calc',
        {
            description:
                '두 숫자와 연산자(+, -, *, /)를 입력받아 사칙연산 결과를 반환합니다.',
            inputSchema: z.object({
                a: z.number().describe('첫 번째 숫자'),
                b: z.number().describe('두 번째 숫자'),
                operator: z
                    .enum(['+', '-', '*', '/'])
                    .describe('연산자 (+, -, *, /)')
            }),
            outputSchema: z.object({
                result: z.number().describe('사칙연산 결과')
            })
        },
        async ({ a, b, operator }) => {
            let result: number

            switch (operator) {
                case '+':
                    result = a + b
                    break
                case '-':
                    result = a - b
                    break
                case '*':
                    result = a * b
                    break
                case '/':
                    if (b === 0) {
                        throw new Error('0으로 나눌 수 없습니다')
                    }
                    result = a / b
                    break
            }

            const text = `${a} ${operator} ${b} = ${result}`

            return {
                content: [
                    {
                        type: 'text' as const,
                        text
                    }
                ],
                structuredContent: {
                    result
                }
            }
        }
    )

    server.registerTool(
        'geo_code',
        {
            description: '도시 이름을 입력받아 위도와 경도 좌표를 반환합니다.',
            inputSchema: z.object({
                city: z.string().min(1).describe('검색할 도시 이름')
            }),
            outputSchema: z.object({
                name: z.string().describe('검색된 도시 이름'),
                country: z.string().describe('국가'),
                latitude: z.number().describe('위도'),
                longitude: z.number().describe('경도')
            })
        },
        async ({ city }) => {
            const url = new URL(GEOCODING_URL)
            url.searchParams.set('name', city)
            url.searchParams.set('count', '1')
            url.searchParams.set('language', 'ko')
            url.searchParams.set('format', 'json')

            const data = await fetchJson<GeocodingResponse>(url.toString())
            const place = data.results?.[0]

            if (!place) {
                throw new Error(`'${city}'에 해당하는 도시를 찾을 수 없습니다`)
            }

            const location = {
                name: place.name,
                country: place.country ?? '',
                latitude: place.latitude,
                longitude: place.longitude
            }
            const text = `${location.name}, ${location.country}: 위도 ${location.latitude}, 경도 ${location.longitude}`

            return {
                content: [
                    {
                        type: 'text' as const,
                        text
                    }
                ],
                structuredContent: location
            }
        }
    )

    server.registerTool(
        'get_weather',
        {
            description:
                '위도와 경도를 입력받아 해당 좌표의 현재 날씨를 반환합니다.',
            inputSchema: z.object({
                latitude: z.number().min(-90).max(90).describe('위도 (-90~90)'),
                longitude: z
                    .number()
                    .min(-180)
                    .max(180)
                    .describe('경도 (-180~180)')
            }),
            outputSchema: z.object({
                temperature: z.number().describe('현재 기온 (°C)'),
                humidity: z.number().describe('상대 습도 (%)'),
                windSpeed: z.number().describe('풍속 (km/h)'),
                weatherCode: z.number().describe('WMO 날씨 코드'),
                condition: z.string().describe('날씨 상태'),
                time: z.string().describe('관측 시각')
            })
        },
        async ({ latitude, longitude }) => {
            const url = new URL(FORECAST_URL)
            url.searchParams.set('latitude', String(latitude))
            url.searchParams.set('longitude', String(longitude))
            url.searchParams.set(
                'current',
                'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m'
            )
            url.searchParams.set('timezone', 'auto')

            const data = await fetchJson<ForecastResponse>(url.toString())
            const current = data.current

            if (!current) {
                throw new Error('현재 날씨 정보를 가져올 수 없습니다')
            }

            const weather = {
                temperature: current.temperature_2m,
                humidity: current.relative_humidity_2m,
                windSpeed: current.wind_speed_10m,
                weatherCode: current.weather_code,
                condition: describeWeather(current.weather_code),
                time: current.time
            }
            const text = `${weather.condition}, 기온 ${weather.temperature}°C, 습도 ${weather.humidity}%, 풍속 ${weather.windSpeed} km/h (${weather.time})`

            return {
                content: [
                    {
                        type: 'text' as const,
                        text
                    }
                ],
                structuredContent: weather
            }
        }
    )

    server.registerTool(
        'generate_image',
        {
            description:
                '프롬프트로 Flux Schnell 이미지를 생성해 JPEG로 반환합니다. 요청 헤더 CLOUDFLARE_ACCOUNT_ID와 CLOUDFLARE_API_TOKEN이 필요합니다.',
            inputSchema: z.object({
                prompt: z
                    .string()
                    .min(1)
                    .max(2048)
                    .describe('생성할 이미지 설명 (1–2048자)'),
                steps: z
                    .number()
                    .int()
                    .min(1)
                    .max(8)
                    .optional()
                    .describe('디퓨전 단계 (1–8, 생략 시 4)')
            })
        },
        async ({ prompt, steps }) => {
            if (!cloudflare) {
                throw new Error(
                    '이미지 생성에는 CLOUDFLARE_ACCOUNT_ID와 CLOUDFLARE_API_TOKEN 헤더가 필요합니다'
                )
            }

            const image = await generateFluxImage(cloudflare, prompt, steps)

            return {
                content: [
                    {
                        type: 'text' as const,
                        text: '이미지를 생성했습니다.'
                    },
                    {
                        type: 'image' as const,
                        data: image,
                        mimeType: 'image/jpeg'
                    }
                ]
            }
        }
    )

    server.registerResource(
        'mock-data',
        MOCK_DATA_URI,
        {
            title: '서버 목업 데이터',
            description:
                '이 서버의 도시 좌표와 현재 날씨 목업 데이터입니다. geo_code와 get_weather 응답과 같은 형태입니다.',
            mimeType: 'application/json'
        },
        async (uri) => ({
            contents: [
                {
                    uri: uri.href,
                    mimeType: 'application/json',
                    text: JSON.stringify(MOCK_DATA, null, 2)
                }
            ]
        })
    )

    server.registerPrompt(
        'code_review',
        {
            title: '코드 리뷰',
            description:
                '코드를 입력받아 정형화된 코드 리뷰를 수행하도록 요청하는 프롬프트를 반환합니다.',
            argsSchema: {
                code: z.string().min(1).describe('리뷰할 소스 코드')
            }
        },
        async ({ code }) => ({
            description: '정형화된 코드 리뷰',
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: [
                            '아래 코드를 리뷰하고, 반드시 다음 형식으로만 답하세요.',
                            '',
                            '## 요약',
                            '- 코드가 하는 일을 한두 문장으로 적습니다.',
                            '- 전반적인 품질을 높음, 보통, 낮음 중 하나로 적습니다.',
                            '',
                            '## 발견 사항',
                            '문제가 없으면 "없음"이라고 적습니다. 있으면 항목마다 다음을 지킵니다.',
                            '- 심각도: 높음 | 중간 | 낮음',
                            '- 위치: 함수, 줄, 또는 구절',
                            '- 문제: 무엇이 잘못되었는지',
                            '- 근거: 왜 문제인지',
                            '- 제안: 어떻게 고칠지',
                            '',
                            '다음 관점을 모두 확인합니다.',
                            '- 정확성: 버그, 경계값, 예외 처리',
                            '- 보안: 입력 검증, 비밀 정보, 주입',
                            '- 성능: 불필요한 연산, 복잡도',
                            '- 가독성과 유지보수: 이름, 구조, 중복',
                            '',
                            '## 우선 수정',
                            '먼저 고칠 항목을 심각도 순으로 최대 3개 적습니다. 없으면 "없음"이라고 적습니다.',
                            '',
                            '코드에 없는 문제는 만들지 마세요. 추측은 추측이라고 표시하세요.',
                            '',
                            '```',
                            code,
                            '```'
                        ].join('\n')
                    }
                }
            ]
        })
    )
}
