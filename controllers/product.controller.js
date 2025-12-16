import { redis } from "../lib/redis.js";
import cloudinary from "../lib/cloudinary.js";
import Product from "../models/product.model.js";

export const getAllProducts = async (req, res) => {
	try {
		const products = await Product.find({}); // find all products
		res.json({ products });
	} catch (error) {
		console.log("Error in getAllProducts controller", error.message);
		res.status(500).json({ message: "Server error", error: error.message });
	}
};

export const getFeaturedProducts = async (req, res) => {
	try {
		let featuredProducts = null;
		
		// Try to get from Redis cache if available
		if (redis) {
			try {
				const cached = await redis.get("featured_products");
				if (cached) {
					return res.json(JSON.parse(cached));
				}
			} catch (redisError) {
				console.log("Redis error (non-critical):", redisError.message);
			}
		}

		// if not in redis, fetch from mongodb
		// .lean() is gonna return a plain javascript object instead of a mongodb document
		// which is good for performance
		featuredProducts = await Product.find({ isFeatured: true }).lean();

		if (!featuredProducts || featuredProducts.length === 0) {
			return res.status(404).json({ message: "No featured products found" });
		}

		// store in redis for future quick access (if Redis is available)
		if (redis) {
			try {
				await redis.set("featured_products", JSON.stringify(featuredProducts));
			} catch (redisError) {
				console.log("Redis set error (non-critical):", redisError.message);
			}
		}

		res.json(featuredProducts);
	} catch (error) {
		console.log("Error in getFeaturedProducts controller", error.message);
		res.status(500).json({ message: "Server error", error: error.message });
	}
};

export const createProduct = async (req, res) => {
	try {
		const { name, description, price, image, category } = req.body;

		// Validation
		if (!name || !description || price === undefined || price === null || !category) {
			return res.status(400).json({ message: "Name, description, price, and category are required" });
		}

		// Validate image
		if (!image || image.trim() === "") {
			return res.status(400).json({ message: "Product image is required" });
		}

		// Convert price to number if it's a string
		const priceNum = typeof price === "string" ? parseFloat(price) : price;
		
		if (isNaN(priceNum) || priceNum < 0) {
			return res.status(400).json({ message: "Price must be a positive number" });
		}

		let cloudinaryResponse = null;

		try {
			// Upload image to Cloudinary
			cloudinaryResponse = await cloudinary.uploader.upload(image, { 
				folder: "products",
				resource_type: "image"
			});
		} catch (cloudinaryError) {
			console.log("Error uploading to Cloudinary:", cloudinaryError.message);
			return res.status(400).json({ 
				message: "Error uploading image to Cloudinary. Please check your image format and try again.",
				error: cloudinaryError.message 
			});
		}

		if (!cloudinaryResponse || !cloudinaryResponse.secure_url) {
			return res.status(400).json({ message: "Failed to upload image. Please try again." });
		}

		const product = await Product.create({
			name,
			description,
			price: priceNum,
			image: cloudinaryResponse.secure_url,
			category,
		});

		// Clear featured products cache when a new product is created
		if (redis) {
			try {
				await redis.del("featured_products");
			} catch (redisError) {
				console.log("Redis delete error (non-critical):", redisError.message);
			}
		}

		res.status(201).json(product);
	} catch (error) {
		console.log("Error in createProduct controller", error.message);
		if (error.name === "ValidationError") {
			return res.status(400).json({ message: error.message });
		}
		res.status(500).json({ message: "Server error", error: error.message });
	}
};

export const deleteProduct = async (req, res) => {
	try {
		const product = await Product.findById(req.params.id);

		if (!product) {
			return res.status(404).json({ message: "Product not found" });
		}

		if (product.image) {
			const publicId = product.image.split("/").pop().split(".")[0];
			try {
				await cloudinary.uploader.destroy(`products/${publicId}`);
				console.log("deleted image from cloduinary");
			} catch (error) {
				console.log("error deleting image from cloduinary", error);
			}
		}

		await Product.findByIdAndDelete(req.params.id);

		res.json({ message: "Product deleted successfully" });
	} catch (error) {
		console.log("Error in deleteProduct controller", error.message);
		res.status(500).json({ message: "Server error", error: error.message });
	}
};

export const getRecommendedProducts = async (req, res) => {
	try {
		const products = await Product.aggregate([
			{
				$sample: { size: 4 },
			},
			{
				$project: {
					_id: 1,
					name: 1,
					description: 1,
					image: 1,
					price: 1,
				},
			},
		]);

		res.json(products);
	} catch (error) {
		console.log("Error in getRecommendedProducts controller", error.message);
		res.status(500).json({ message: "Server error", error: error.message });
	}
};

export const getProductsByCategory = async (req, res) => {
	const { category } = req.params;
	try {
		const products = await Product.find({ category });
		res.json({ products });
	} catch (error) {
		console.log("Error in getProductsByCategory controller", error.message);
		res.status(500).json({ message: "Server error", error: error.message });
	}
};

export const toggleFeaturedProduct = async (req, res) => {
	try {
		const product = await Product.findById(req.params.id);
		if (product) {
			product.isFeatured = !product.isFeatured;
			const updatedProduct = await product.save();
			await updateFeaturedProductsCache();
			res.json(updatedProduct);
		} else {
			res.status(404).json({ message: "Product not found" });
		}
	} catch (error) {
		console.log("Error in toggleFeaturedProduct controller", error.message);
		res.status(500).json({ message: "Server error", error: error.message });
	}
};

async function updateFeaturedProductsCache() {
	try {
		// The lean() method  is used to return plain JavaScript objects instead of full Mongoose documents. This can significantly improve performance

		const featuredProducts = await Product.find({ isFeatured: true }).lean();
		if (redis) {
			try {
				await redis.set("featured_products", JSON.stringify(featuredProducts));
			} catch (redisError) {
				console.log("Redis set error in cache update (non-critical):", redisError.message);
			}
		}
	} catch (error) {
		console.log("error in update cache function:", error.message);
	}
}
