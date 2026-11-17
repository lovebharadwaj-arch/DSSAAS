
"""Classification algorithm factories.

All classifiers are exposed through a consistent registry so the
supervised trainer can instantiate them without changing its interface.
"""

from sklearn.ensemble import (
    AdaBoostClassifier,
    BaggingClassifier,
    ExtraTreesClassifier,
    GradientBoostingClassifier,
    HistGradientBoostingClassifier,
    RandomForestClassifier,
)

from sklearn.discriminant_analysis import (
    LinearDiscriminantAnalysis,
    QuadraticDiscriminantAnalysis,
)

from sklearn.linear_model import (
    LogisticRegression,
    PassiveAggressiveClassifier,
    Perceptron,
    RidgeClassifier,
    SGDClassifier,
)

from sklearn.multiclass import (
    OneVsOneClassifier,
    OneVsRestClassifier,
)

from sklearn.naive_bayes import (
    BernoulliNB,
    GaussianNB,
)

from sklearn.neighbors import (
    KNeighborsClassifier,
    RadiusNeighborsClassifier,
)

from sklearn.neural_network import MLPClassifier

from sklearn.svm import (
    LinearSVC,
    NuSVC,
    SVC,
)

from sklearn.tree import DecisionTreeClassifier


CLASSIFIERS = {

    # ==========================================
    # LINEAR CLASSIFICATION
    # ==========================================

    "logistic_regression": lambda: LogisticRegression(
        max_iter=1000,
        class_weight="balanced",
        random_state=42,
    ),

    "sgd_classifier": lambda: SGDClassifier(
        loss="log_loss",
        max_iter=2000,
        class_weight="balanced",
        random_state=42,
    ),

    "ridge_classifier": lambda: RidgeClassifier(
        class_weight="balanced",
    ),

    "perceptron": lambda: Perceptron(
        max_iter=2000,
        class_weight="balanced",
        random_state=42,
    ),

    "passive_aggressive": lambda: PassiveAggressiveClassifier(
        max_iter=2000,
        class_weight="balanced",
        random_state=42,
    ),

    # ==========================================
    # NEAREST NEIGHBORS
    # ==========================================

    "knn": lambda: KNeighborsClassifier(
        n_neighbors=5,
    ),

    "radius_neighbors": lambda: RadiusNeighborsClassifier(
        radius=2.0,
        outlier_label="most_frequent",
    ),

    # ==========================================
    # TREE-BASED CLASSIFICATION
    # ==========================================

    "decision_tree": lambda: DecisionTreeClassifier(
        random_state=42,
        class_weight="balanced",
    ),

    "random_forest": lambda: RandomForestClassifier(
        n_estimators=200,
        random_state=42,
        class_weight="balanced",
        n_jobs=-1,
    ),

    "extra_trees": lambda: ExtraTreesClassifier(
        n_estimators=200,
        random_state=42,
        class_weight="balanced",
        n_jobs=-1,
    ),

    "gradient_boosting": lambda: GradientBoostingClassifier(
        random_state=42,
    ),

    "hist_gradient_boosting": lambda: HistGradientBoostingClassifier(
        max_iter=100,
        random_state=42,
    ),

    # ==========================================
    # ENSEMBLE CLASSIFICATION
    # ==========================================

    "adaboost": lambda: AdaBoostClassifier(
        n_estimators=100,
        random_state=42,
    ),

    "bagging": lambda: BaggingClassifier(
    estimator=DecisionTreeClassifier(random_state=42),
    n_estimators=20,
    random_state=42,
    n_jobs=1,
    ),

    # ==========================================
    # SUPPORT VECTOR MACHINES
    # ==========================================

    "svm": lambda: SVC(
        class_weight="balanced",
    ),

    "linear_svc": lambda: LinearSVC(
        class_weight="balanced",
        max_iter=5000,
        random_state=42,
    ),

    "nu_svc": lambda: NuSVC(
        nu=0.2,
    ),

    # ==========================================
    # NAIVE BAYES
    # ==========================================

    "naive_bayes": lambda: GaussianNB(),

    "bernoulli_nb": lambda: BernoulliNB(),

    # ==========================================
    # NEURAL NETWORK
    # ==========================================

    "mlp": lambda: MLPClassifier(
        hidden_layer_sizes=(100,),
        max_iter=500,
        random_state=42,
    ),

    # ==========================================
    # DISCRIMINANT ANALYSIS
    # ==========================================

    "linear_discriminant": lambda: LinearDiscriminantAnalysis(),

    "quadratic_discriminant": lambda: QuadraticDiscriminantAnalysis(),

    # ==========================================
    # MULTICLASS STRATEGIES
    # ==========================================

    "one_vs_rest": lambda: OneVsRestClassifier(
        LogisticRegression(max_iter=1000)
    ),

    "one_vs_one": lambda: OneVsOneClassifier(
        SVC()
    ),
}
