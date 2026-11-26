import { hybridModel } from "./firebase.js";

const res = await hybridModel.generateContent("Reply with just the word: ready");
console.log(res.response.text());
