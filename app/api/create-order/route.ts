import { randomUUID } from "node:crypto";
import { paymentConfig, razorpayRequest, registrationFailure, registrationRequest } from "../registration-services";

export async function POST(request: Request) {
  const form = await request.json().catch(() => null);
  const name = typeof form?.name === "string" ? form.name.trim() : "";
  const mobile = typeof form?.mobile === "string" ? form.mobile.trim() : "";
  const email = typeof form?.email === "string" ? form.email.trim() : "";

  if (
    name.length < 2 || name.length > 120 ||
    !/^[6-9]\d{9}$/.test(mobile) ||
    email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !Number.isInteger(form?.age) || form.age < 5 || form.age > 100 ||
    !["Male", "Female", "Other"].includes(form.gender) ||
    form.raceCategory !== "3K Fun Run"
  ) {
    return Response.json({ success: false, message: "Please check your registration details." }, { status: 400 });
  }

  try {
    const config = paymentConfig();
    const amount = Math.round(Number(process.env.NEXT_PUBLIC_REGISTRATION_FEE_INR || 150) * 100);
    if (!Number.isSafeInteger(amount) || amount < 100) {
      return Response.json({ success: false, message: "Registration fee is misconfigured." }, { status: 503 });
    }

    const registrationId = randomUUID();
    const order = await razorpayRequest<{ id: string }>(config, "orders", {
      amount,
      currency: "INR",
      receipt: registrationId
    });

    await registrationRequest(config, "", "POST", {
      id: registrationId,
      name,
      mobile,
      email,
      age: form.age,
      gender: form.gender,
      race_category: form.raceCategory,
      amount_paise: amount,
      razorpay_order_id: order.id
    });

    return Response.json({ success: true, orderId: order.id, amount, currency: "INR", keyId: config.keyId });
  } catch (error) {
    return registrationFailure(error);
  }
}
