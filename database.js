const mongoose = require("mongoose")

const userSchema = new mongoose.Schema({
    telegramId : {type : Number, required : true , unique : true},
    name : {type : String, required: true},
cart: [{
    product: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product"
    },
    quantity: Number,
    
}],    admin : {type : Boolean , default: false},
banned : {type : Boolean , required : true}
})
const productSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },

    price: {
        type: Number,
        required: true
    },
       quantity: {
    type: Number,
    required: true,
    default: 0,
    min:0,
    max : 100
},


});
const ordersSchema = new mongoose.Schema({
    items : [{
        product : {type : mongoose.Schema.Types.ObjectId , ref : "Product"},
        quantity : Number ,
        price : Number
    }],
    user : {type : mongoose.Schema.Types.ObjectId , required : true , ref : "User"},
    totalPrice : {type : Number , required : true },
    status : {type: String , required : true , enum :  ["در انتظار تایید","تایید شده","پایان یافته"]},
    projectDescription: String
    
},{timestamps : true })
const User = mongoose.model("User",userSchema)
const Product = mongoose.model("Product",productSchema)
const Order = mongoose.model("Order", ordersSchema)
module.exports = { User, Product , Order}
