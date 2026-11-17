"""Central catalog of supported machine-learning algorithms."""

ALGORITHM_REGISTRY = {
    "classification": {
        "logistic_regression": "Logistic Regression",
        "sgd_classifier": "Stochastic Gradient Descent Classifier",
        "ridge_classifier": "Ridge Classifier",
        "perceptron": "Perceptron",
        "passive_aggressive": "Passive Aggressive Classifier",
        "knn": "K-Nearest Neighbors",
        "radius_neighbors": "Radius Neighbors Classifier",
        "decision_tree": "Decision Tree Classifier",
        "random_forest": "Random Forest Classifier",
        "extra_trees": "Extra Trees Classifier",
        "gradient_boosting": "Gradient Boosting Classifier",
        "hist_gradient_boosting": "Histogram Gradient Boosting Classifier",
        "adaboost": "AdaBoost Classifier",
        "bagging": "Bagging Classifier",
        "svm": "Support Vector Classifier",
        "linear_svc": "Linear Support Vector Classifier",
        "nu_svc": "Nu Support Vector Classifier",
        "naive_bayes": "Gaussian Naive Bayes",
        "bernoulli_nb": "Bernoulli Naive Bayes",
        "mlp": "Multi-layer Perceptron Classifier",
        "linear_discriminant": "Linear Discriminant Analysis",
        "quadratic_discriminant": "Quadratic Discriminant Analysis",
        "one_vs_rest": "One-vs-Rest Classifier",
        "one_vs_one": "One-vs-One Classifier",
    },

    "regression": {
        "linear_regression": "Linear Regression",
        "ridge": "Ridge Regression",
        "lasso": "Lasso Regression",
        "elastic_net": "Elastic Net Regression",
        "bayesian_ridge": "Bayesian Ridge Regression",
        "huber": "Huber Regression",
        "sgd_regressor": "Stochastic Gradient Descent Regressor",
        "passive_aggressive": "Passive Aggressive Regressor",
        "theil_sen": "Theil-Sen Regressor",
        "polynomial_regression": "Polynomial Regression",
        "decision_tree": "Decision Tree Regressor",
        "random_forest": "Random Forest Regressor",
        "extra_trees": "Extra Trees Regressor",
        "gradient_boosting": "Gradient Boosting Regressor",
        "hist_gradient_boosting": "Histogram Gradient Boosting Regressor",
        "adaboost": "AdaBoost Regressor",
        "bagging": "Bagging Regressor",
        "knn": "K-Nearest Neighbors Regressor",
        "svr": "Support Vector Regression",
        "linear_svr": "Linear Support Vector Regression",
        "nu_svr": "Nu Support Vector Regression",
        "kernel_ridge": "Kernel Ridge Regression",
        "mlp": "Multi-layer Perceptron Regressor",
        "quantile": "Quantile Regression",
        "poisson": "Poisson Regression",
        "gamma": "Gamma Regression",
        "tweedie": "Tweedie Regression",
    },

    "clustering": {
        "kmeans": "K-Means",
        "mini_batch_kmeans": "Mini-Batch K-Means",
        "dbscan": "DBSCAN",
        "agglomerative": "Agglomerative Clustering",
        "gaussian_mixture": "Gaussian Mixture",
        "mean_shift": "Mean Shift",
        "spectral": "Spectral Clustering",
    },

    "dimensionality_reduction": {
        "pca": "Principal Component Analysis",
        "truncated_svd": "Truncated SVD",
        "kernel_pca": "Kernel PCA",
        "isomap": "Isomap",
        "factor_analysis": "Factor Analysis",
        "nmf": "Non-negative Matrix Factorization",
    },

    "anomaly_detection": {
        "isolation_forest": "Isolation Forest",
        "local_outlier_factor": "Local Outlier Factor",
        "one_class_svm": "One-Class SVM",
        "elliptic_envelope": "Elliptic Envelope",
    },
}


def get_algorithms():
    """Return a JSON-serializable copy of the algorithm catalog."""

    return {
        task: [
            {"id": algorithm_id, "name": name}
            for algorithm_id, name in algorithms.items()
        ]
        for task, algorithms in ALGORITHM_REGISTRY.items()
    }
