export class RegistrationError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function registrationFailure(error: unknown) {
  if (error instanceof RegistrationError) {
    return Response.json({ success: false, message: error.message }, { status: error.status });
  }

  return Response.json(
    { success: false, message: "Registration service is temporarily unavailable. Please try again." },
    { status: 502 }
  );
}

export function paymentConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const supabaseKey = process.env.SUPABASE_SECRET_KEY?.trim();

  if (!keyId || !keySecret || !supabaseUrl || !supabaseKey) {
    throw new RegistrationError("Payments are not configured yet. Please contact the organizer.", 503);
  }

  return { keyId, keySecret, supabaseUrl, supabaseKey };
}

type PaymentConfig = ReturnType<typeof paymentConfig>;

export async function razorpayRequest<T>(config: PaymentConfig, path: string, body?: object): Promise<T> {
  const auth = Buffer.from(config.keyId + ":" + config.keySecret).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Basic " + auth, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10000)
  });

  if (!response.ok) {
    console.error("Razorpay request failed", response.status);
    throw new RegistrationError("Razorpay is temporarily unavailable. Please try again.", 502);
  }
  return response.json();
}

export async function registrationRequest(
  config: PaymentConfig,
  query = "",
  method = "GET",
  body?: object
) {
  const response = await fetch(config.supabaseUrl + "/rest/v1/registrations" + query, {
    method,
    headers: {
      apikey: config.supabaseKey,
      "Content-Type": "application/json",
      Prefer: method === "PATCH" ? "return=representation" : "return=minimal"
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10000)
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    console.error("Supabase registration request failed", response.status, error?.code);
    throw new RegistrationError("The registration database is temporarily unavailable. Please try again.", 502);
  }
  return response;
}

export async function sendRegistrationSms(mobile: string, registrationId: string) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const sender = process.env.TWILIO_FROM_NUMBER?.trim();

  if (!accountSid || !/^AC[0-9a-f]{32}$/i.test(accountSid) || !authToken || !sender) {
    console.error("Registration SMS skipped: Twilio configuration is missing or invalid.");
    return;
  }

  try {
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: "Basic " + Buffer.from(accountSid + ":" + authToken).toString("base64")
        },
        body: new URLSearchParams({
          From: sender,
          To: "+91" + mobile,
          Body: `Your 3K Fun Run registration is confirmed. Registration ID: ${registrationId}.`
        }),
        signal: AbortSignal.timeout(5000)
      }
    );

    if (!response.ok) {
      const error = await response.json().catch(() => null);
      console.error("Twilio registration SMS rejected", response.status, error?.code);
    }
  } catch {
    console.error("Twilio registration SMS request failed");
  }
}
