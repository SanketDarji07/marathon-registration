import { createHmac, timingSafeEqual } from "node:crypto";
import { paymentConfig, razorpayRequest, RegistrationError, registrationFailure, registrationRequest, sendRegistrationSms } from "../registration-services";

type Registration = {
  id: string;
  mobile: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  amount_paise: number;
};

type Payment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  amount_refunded: number;
};

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const orderId = body?.razorpay_order_id;
  const paymentId = body?.razorpay_payment_id;
  const signature = body?.razorpay_signature;

  if (
    typeof orderId !== "string" || !/^order_[a-zA-Z0-9]{1,64}$/.test(orderId) ||
    typeof paymentId !== "string" || !/^pay_[a-zA-Z0-9]{1,64}$/.test(paymentId) ||
    typeof signature !== "string" || !/^[a-fA-F0-9]{64}$/.test(signature)
  ) {
    return Response.json({ success: false, message: "Invalid payment details." }, { status: 400 });
  }

  try {
    const config = paymentConfig();
    const filter = "?razorpay_order_id=eq." + orderId;
    const columns = "&select=id,mobile,razorpay_order_id,razorpay_payment_id,amount_paise";
    const lookup = await registrationRequest(config, filter + columns);
    const [registration] = (await lookup.json()) as Registration[];
    if (!registration) {
      throw new RegistrationError("Registration order was not found.", 404);
    }

    const expected = createHmac("sha256", config.keySecret)
      .update(registration.razorpay_order_id + "|" + paymentId)
      .digest();
    if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
      throw new RegistrationError("Payment signature could not be verified.", 400);
    }

    if (registration.razorpay_payment_id !== paymentId) {
      if (registration.razorpay_payment_id) {
        throw new RegistrationError("This registration already has a different payment.", 409);
      }

      const payment = await razorpayRequest<Payment>(config, "payments/" + paymentId);
      if (
        payment.id !== paymentId || payment.order_id !== registration.razorpay_order_id ||
        payment.amount !== registration.amount_paise || payment.currency !== "INR" ||
        payment.amount_refunded !== 0
      ) {
        throw new RegistrationError("Payment does not match this registration.", 409);
      }
      if (payment.status !== "captured") {
        throw new RegistrationError("Payment capture is pending. Please retry verification shortly.", 409);
      }

      const update = await registrationRequest(
        config, filter + "&razorpay_payment_id=is.null" + columns, "PATCH",
        { razorpay_payment_id: paymentId, paid_at: new Date().toISOString() }
      );
      const changed = (await update.json()) as Registration[];
      const [paidRegistration] = changed;
      if (paidRegistration) {
        await sendRegistrationSms(paidRegistration.mobile, paidRegistration.id);
      } else {
        const current = await registrationRequest(config, filter + columns);
        const [saved] = (await current.json()) as Registration[];
        if (saved?.razorpay_payment_id !== paymentId) {
          throw new RegistrationError("This registration already has a different payment.", 409);
        }
      }
    }

    return Response.json({ success: true, registrationId: registration.id, paymentId });
  } catch (error) {
    return registrationFailure(error);
  }
}
