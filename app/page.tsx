"use client";

import { FormEvent, useMemo, useState } from "react";
import type {
  CreateOrderResponse,
  Gender,
  RaceCategory,
  VerifyPaymentResponse
} from "@/types/registration";

declare global {
  interface Window {
    Razorpay?: any;
  }
}

type FormState = {
  name: string;
  mobile: string;
  email: string;
  age: string;
  gender: Gender | "";
  raceCategory: RaceCategory;
};

type PaymentResult = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type StatusState = {
  type: "idle" | "loading" | "success" | "error";
  message: string;
  registrationId?: string;
  paymentId?: string;
};

const initialForm: FormState = {
  name: "",
  mobile: "",
  email: "",
  age: "",
  gender: "",
  raceCategory: "3K Fun Run"
};

function loadRazorpayScript() {
  return new Promise<boolean>((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function HomePage() {
  const [form, setForm] = useState<FormState>(initialForm);
  const [status, setStatus] = useState<StatusState>({
    type: "idle",
    message: ""
  });

  const fee = useMemo(() => {
    return Number(process.env.NEXT_PUBLIC_REGISTRATION_FEE_INR || 150);
  }, []);

  const [pendingPayment, setPendingPayment] = useState<PaymentResult | null>(null);
  const isLoading = status.type === "loading";

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({
      ...current,
      [key]: value
    }));
  }

  function validateClient() {
    if (form.name.trim().length < 2) {
      return "Please enter your full name.";
    }

    if (!/^[6-9]\d{9}$/.test(form.mobile)) {
      return "Please enter a valid 10-digit Indian mobile number.";
    }

    if (!/^\S+@\S+\.\S+$/.test(form.email)) {
      return "Please enter a valid email address.";
    }

    const age = Number(form.age);

    if (!Number.isInteger(age) || age < 5 || age > 100) {
      return "Please enter a valid age between 5 and 100.";
    }

    if (!form.gender) {
      return "Please select gender.";
    }

    return null;
  }

  async function verifyPayment(response: PaymentResult) {
    setPendingPayment(response);
    setStatus({
      type: "loading",
      message: "Verifying payment and saving registration..."
    });

    try {
      const verifyResponse = await fetch("/api/verify-payment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(response)
      });

      const verifyData =
        (await verifyResponse.json().catch(() => null)) as VerifyPaymentResponse;

      if (!verifyResponse.ok || !verifyData?.success) {
        throw new Error(
          verifyData?.message ||
            "Payment verification failed. Please contact support."
        );
      }

      setStatus({
        type: "success",
        message:
          verifyData?.message || "Registration confirmed successfully.",
        registrationId: verifyData.registrationId,
        paymentId: verifyData.paymentId
      });

      setPendingPayment(null);
    setForm(initialForm);
    } catch (verifyError) {
      setStatus({
        type: "error",
        message:
          verifyError instanceof Error
            ? verifyError.message
            : "Payment was completed, but verification failed. Please contact support."
      });
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isLoading || pendingPayment) return;

    const validationError = validateClient();

    if (validationError) {
      setStatus({
        type: "error",
        message: validationError
      });
      return;
    }

    setStatus({
      type: "loading",
      message: "Creating payment order..."
    });

    const razorpayLoaded = await loadRazorpayScript();

    if (!razorpayLoaded) {
      setStatus({
        type: "error",
        message:
          "Razorpay checkout could not be loaded. Please check your internet connection."
      });
      return;
    }

    const registrationData = {
      name: form.name.trim(),
      mobile: form.mobile.trim(),
      email: form.email.trim(),
      age: Number(form.age),
      gender: form.gender as Gender,
      raceCategory: form.raceCategory
    };

    try {
      const orderResponse = await fetch("/api/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(registrationData)
      });

      const orderData = (await orderResponse.json().catch(() => null)) as CreateOrderResponse;

      if (!orderResponse.ok || !orderData?.success) {
        throw new Error(orderData?.message || "Unable to create payment order.");
      }

      setStatus({
        type: "loading",
        message: "Opening secure payment window..."
      });

      const options = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "3K Fun Run",
        description: "3K Fun Run Registration Fee",
        order_id: orderData.orderId,
        prefill: {
          name: registrationData.name,
          email: registrationData.email,
          contact: registrationData.mobile
        },
        notes: {
          raceCategory: registrationData.raceCategory
        },
        theme: {
          color: "#2563eb"
        },
        handler: verifyPayment,
        modal: {
          ondismiss: function () {
            setStatus({
              type: "idle",
              message: "Payment window closed. Your registration is not confirmed."
            });
          }
        }
      };

      const razorpay = new window.Razorpay(options);

      razorpay.on("payment.failed", function (response: any) {
        setStatus({
          type: "error",
          message:
            response?.error?.description ||
            "Payment failed. Please try again."
        });
      });

      razorpay.open();
    } catch (error) {
      setStatus({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Something went wrong. Please try again."
      });
    }
  }

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <section className="mx-auto max-w-6xl">
        <header className="race-banner relative isolate mb-6 flex h-[110px] max-h-[150px] items-center justify-between gap-3 overflow-hidden rounded-2xl px-5 text-white shadow-sm sm:h-[136px] sm:px-8">
          <div aria-hidden="true" className="race-banner-track" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-orange-200">
              Official Registration
            </p>
            <p className="mt-1 text-2xl font-black tracking-tight sm:text-4xl">
              3K Fun Run
            </p>
          </div>
          <p className="shrink-0 rounded-full bg-slate-950/80 px-3 py-2 text-sm font-bold ring-1 ring-white/25 sm:px-4">
            Fee {String.fromCharCode(8377)}{fee}
          </p>
        </header>

        <div className="grid gap-7 lg:grid-cols-[1fr_440px]">
          <div className="relative overflow-hidden rounded-[2rem] bg-slate-950 p-7 text-white shadow-soft sm:p-10">
            <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-500/40 blur-3xl" />
            <div className="absolute -bottom-32 left-16 h-72 w-72 rounded-full bg-orange-400/30 blur-3xl" />

            <div className="relative">
              <p className="mb-4 inline-flex rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-blue-100 ring-1 ring-white/15">
                Secure registration with Razorpay payment
              </p>

              <h1 className="max-w-2xl text-4xl font-black leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                Register for the 3K Fun Run
              </h1>

              <p className="mt-5 max-w-xl text-base leading-8 text-slate-300 sm:text-lg">
                Fill in your details and pay ₹{fee} to receive your registration ID and payment ID on this page.
              </p>

              <div className="mt-8 grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-white/10 p-5">
                  <p className="text-sm text-slate-300">Category</p>
                  <p className="mt-2 text-2xl font-black">3K</p>
                  <p className="mt-1 text-sm text-slate-400">Fun Run</p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/10 p-5">
                  <p className="text-sm text-slate-300">Fee</p>
                  <p className="mt-2 text-2xl font-black">₹{fee}</p>
                  <p className="mt-1 text-sm text-slate-400">Per runner</p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/10 p-5">
                  <p className="text-sm text-slate-300">Confirmation</p>
                  <p className="mt-2 text-2xl font-black">On-screen</p>
                  <p className="mt-1 text-sm text-slate-400">After payment</p>
                </div>
              </div>

              <div className="mt-8 rounded-2xl border border-blue-300/20 bg-blue-500/10 p-5">
                <p className="font-bold text-blue-100">What happens after payment?</p>
                <div className="mt-3 grid gap-3 text-sm text-slate-300 sm:grid-cols-3">
                  <p>1. Payment is verified securely.</p>
                  <p>2. Registration is saved in database.</p>
                  <p>3. Your registration and payment IDs appear here.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[2rem] border border-white bg-white p-6 shadow-soft sm:p-8">
            <h2 className="text-2xl font-black text-slate-950">
              Registration Form
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              Your registration will be confirmed only after successful payment.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-800">
                  Full name
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  placeholder="Enter full name"
                  disabled={isLoading}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-slate-950 outline-none ring-blue-600 transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 disabled:bg-slate-100"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold text-slate-800">
                  Mobile number
                </label>
                <input
                  type="tel"
                  value={form.mobile}
                  onChange={(event) =>
                    updateField(
                      "mobile",
                      event.target.value.replace(/\D/g, "").slice(0, 10)
                    )
                  }
                  placeholder="10-digit mobile number"
                  disabled={isLoading}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-slate-950 outline-none ring-blue-600 transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 disabled:bg-slate-100"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold text-slate-800">
                  Email
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => updateField("email", event.target.value)}
                  placeholder="name@example.com"
                  disabled={isLoading}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-slate-950 outline-none ring-blue-600 transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 disabled:bg-slate-100"
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-800">
                    Age
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="100"
                    value={form.age}
                    onChange={(event) => updateField("age", event.target.value)}
                    placeholder="Age"
                    disabled={isLoading}
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-slate-950 outline-none ring-blue-600 transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 disabled:bg-slate-100"
                    required
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-800">
                    Gender
                  </label>
                  <select
                    value={form.gender}
                    onChange={(event) =>
                      updateField("gender", event.target.value as FormState["gender"])
                    }
                    disabled={isLoading}
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-slate-950 outline-none ring-blue-600 transition focus:border-blue-600 focus:ring-2 disabled:bg-slate-100"
                    required
                  >
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold text-slate-800">
                  Race category
                </label>
                <select
                  value={form.raceCategory}
                  onChange={(event) =>
                    updateField(
                      "raceCategory",
                      event.target.value as FormState["raceCategory"]
                    )
                  }
                  disabled={isLoading}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-slate-950 outline-none ring-blue-600 transition focus:border-blue-600 focus:ring-2 disabled:bg-slate-100"
                  required
                >
                  <option value="3K Fun Run">3K Fun Run</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={isLoading || !!pendingPayment}
                className="w-full rounded-2xl bg-blue-700 px-5 py-4 font-black text-white shadow-lg shadow-blue-700/25 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {isLoading ? "Please wait..." : `Pay ₹${fee} and Register`}
              </button>
            </form>

            {status.message ? (
              <div
                className={`mt-5 rounded-2xl border p-4 text-sm leading-6 ${
                  status.type === "success"
                    ? "border-green-200 bg-green-50 text-green-800"
                    : status.type === "error"
                      ? "border-red-200 bg-red-50 text-red-800"
                      : "border-blue-200 bg-blue-50 text-blue-800"
                }`}
              >
                <p className="font-bold">{status.message}</p>

                {pendingPayment && status.type === "error" ? (
                  <div className="mt-3">
                    <p>Payment ID: {pendingPayment.razorpay_payment_id}</p>
                    <button
                      type="button"
                      className="mt-2 font-bold underline"
                      onClick={() => void verifyPayment(pendingPayment)}
                    >
                      Retry payment verification
                    </button>
                  </div>
                ) : null}

                {status.registrationId ? (
                  <p className="mt-2">
                    Registration ID:{" "}
                    <span className="font-black">{status.registrationId}</span>
                  </p>
                ) : null}

                {status.paymentId ? (
                  <p className="mt-1">
                    Payment ID:{" "}
                    <span className="font-black">{status.paymentId}</span>
                  </p>
                ) : null}
              </div>
            ) : null}

            <p className="mt-5 text-xs leading-5 text-slate-500">
              By registering, participant confirms that the provided details are
              correct. Payment is processed securely through Razorpay.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
