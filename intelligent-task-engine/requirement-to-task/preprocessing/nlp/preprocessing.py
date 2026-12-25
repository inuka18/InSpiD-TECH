
import spacy

# Load spaCy English model
try:
    nlp = spacy.load("en_core_web_sm")
except OSError as exc:
    raise RuntimeError(
        "English model not found. Run: "
        "python -m spacy download en_core_web_sm"
    ) from exc


def get_noun_phrase(token, noun_chunks):
    """
    Find the complete noun phrase containing a token.
    Example: 'accounts' -> 'employee accounts'
    """

    for chunk in noun_chunks:
        if chunk.start <= token.i < chunk.end:
            return chunk.text.strip()

    return token.text.strip()


def extract_objects(token, noun_chunks):
    """
    Extract direct objects and passive subjects.
    Do not treat prepositional phrases such as
    'in the database' or 'to customers' as separate objects.
    """

    objects = []

    for child in token.children:

        if child.dep_ in (
            "dobj",
            "obj",
            "attr",
            "oprd",
            "nsubjpass",
            "nsubj:pass"
        ):
            phrase = get_noun_phrase(child, noun_chunks)
            objects.append(phrase)

    return list(dict.fromkeys(objects))


def extract_nested_objects(token, noun_chunks):
    """
    Recover objects attached to a nested verb.

    Example:
    upload profile pictures

    spaCy may parse:
    upload -> profile -> pictures

    Expected object:
    profile pictures
    """

    objects = []

    for child in token.children:

        # Check nested verb structures
        if child.dep_ in ("xcomp", "ccomp"):

            # Avoid treating another supported action as an object modifier
            if child.lemma_.lower() in ACTION_VERBS:
                continue

            for grandchild in child.children:

                if grandchild.dep_ in (
                    "dobj",
                    "obj",
                    "attr",
                    "oprd"
                ):
                    phrase = get_noun_phrase(
                        grandchild,
                        noun_chunks
                    )

                    # Include the nested word when spaCy
                    # incorrectly classifies it as a verb.
                    combined_phrase = (
                        child.text + " " + phrase
                    ).strip()

                    objects.append(combined_phrase)

    return list(dict.fromkeys(objects))


def extract_shared_objects(token, noun_chunks):
    """
    If a coordinated action has no object, look for an object
    attached to another coordinated action.

    Example:
    approve or reject employee leave requests

    Both approve and reject should receive:
    employee leave requests
    """

    objects = []

    # Check the parent action if this action is a conjunction.
    if token.dep_ == "conj" and token.head.pos_ in ("VERB", "AUX"):
        objects.extend(extract_objects(token.head, noun_chunks))

    # Check coordinated child actions.
    for child in token.children:
        if child.dep_ == "conj" and child.pos_ in ("VERB", "AUX"):
            objects.extend(extract_objects(child, noun_chunks))

    return list(dict.fromkeys(objects))


ACTION_VERBS = {
    "create", "register", "validate", "verify",
    "store", "save", "update", "delete",
    "retrieve", "assign", "send", "generate",
    "calculate", "display", "show", "upload",
    "download", "search", "filter", "approve",
    "reject", "manage", "process", "review",
    "track", "monitor", "export", "import",
    "restart", "encrypt", "synchronize",
    "change", "view"
}


def is_misparsed_coordinated_action(token):
    """
    Recover known action words incorrectly classified as nouns.

    Supports patterns such as:
    store employee details
    display report results

    Checks up to three ancestor levels for a coordinated noun.
    """

    if token.pos_ != "NOUN":
        return False

    if token.lemma_.lower() not in ACTION_VERBS:
        return False

    if token.dep_ != "compound":
        return False

    current = token.head

    for _ in range(3):
        if current.dep_ == "conj":
            return True

        if current.head == current:
            break

        current = current.head

    return False



def extract_recovered_object(token, noun_chunks):
    """
    Extract the object words that follow a recovered action.

    Example:
    'store employee details' -> 'employee details'
    'display report results' -> 'report results'
    """

    for chunk in noun_chunks:
        if chunk.start <= token.i < chunk.end:
            object_text = token.doc[token.i + 1:chunk.end].text.strip()

            if object_text:
                return [object_text]

    return []


def analyze_requirement(text):
    doc = nlp(text)

    sentences = [
        sentence.text.strip()
        for sentence in doc.sents
    ]

    noun_chunks = list(doc.noun_chunks)

    noun_phrases = [
        chunk.text.strip()
        for chunk in noun_chunks
    ]

    extracted_actions = []

    excluded_verbs = {
        "be", "have", "do", "allow",
        "shall", "can", "must"
    }

    for token in doc:

        action = token.lemma_.lower()

        # Normal verb detection
        is_normal_verb = token.pos_ == "VERB"

        # Recover verbs incorrectly classified as nouns
        is_recovered_verb = is_misparsed_coordinated_action(token)

        if not (is_normal_verb or is_recovered_verb):
            continue

        # Exclude participles used as noun modifiers.
        if token.dep_ == "amod":
            continue

        # Only extract supported implementation actions.
        # This prevents unrelated verbs such as "use" and
        # "receive" from becoming development tasks.
        if action not in ACTION_VERBS:
            continue

        if action in excluded_verbs:
            continue

        if is_recovered_verb:
            objects = extract_recovered_object(
                token,
                noun_chunks
            )
        else:
            objects = extract_objects(
                token,
                noun_chunks
            )

        # If the action has no direct object,
        # check nested objects first.
        if not objects:
            objects = extract_nested_objects(
                token,
                noun_chunks
            )

        # If still empty, inherit from a coordinated action.
        if not objects:
            objects = extract_shared_objects(
                token,
                noun_chunks
            )

        is_passive = any(
            child.dep_ in (
                "nsubjpass",
                "nsubj:pass",
                "auxpass",
                "aux:pass"
            )
            for child in token.children
        )

        extracted_actions.append({
            "action": action,
            "original_action": token.text,
            "objects": objects,
            "is_passive": is_passive,
            "dependency": token.dep_,
            "sentence": token.sent.text.strip()
        })

    return {
        "sentences": sentences,
        "noun_phrases": noun_phrases,
        "actions": extracted_actions
    }


def debug_requirement(text):
    doc = nlp(text)

    print("\nTOKEN ANALYSIS:")
    print("-" * 80)

    for token in doc:
        print(
            f"Word: {token.text:<15} "
            f"Lemma: {token.lemma_:<12} "
            f"POS: {token.pos_:<8} "
            f"Tag: {token.tag_:<8} "
            f"Dependency: {token.dep_:<10} "
            f"Head: {token.head.text}"
        )

