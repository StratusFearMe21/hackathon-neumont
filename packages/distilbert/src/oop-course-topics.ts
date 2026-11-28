import type { KeyphraseVocabularyEntry } from "./index.js";

export const OOP_COURSE_TOPICS = [
  // Module 1
  { label: "Review", aliases: ["course review", "review material"] },
  {
    label: "Compilers",
    aliases: ["compiler", "compilation", "compiled languages", "compiled language", "javac"],
  },
  {
    label: "Interpreters",
    aliases: ["interpreter", "interpreted language", "interpreted languages", "interpreting code"],
  },
  {
    label: "Hybrid",
    aliases: [
      "hybrid execution", "hybrid approach", "hybrid model", "hybrid compilation",
      "hybrid compiler", "hybrid interpreter", "hybrid compiler and interpreter",
    ],
  },
  {
    label: "Command Line",
    aliases: [
      "command-line", "CLI", "terminal", "command prompt", "command-line interface",
      "command line interface", "command line arguments", "command-line arguments",
    ],
  },
  {
    label: "DRY and KISS",
    aliases: [
      "DRY", "KISS", "KISS and DRY", "DRY & KISS", "don't repeat yourself",
      "do not repeat yourself", "keep it simple", "keep it simple stupid",
    ],
  },
  {
    label: "ArrayLists",
    aliases: ["ArrayList", "array list", "array lists", "Java ArrayList", "Java ArrayLists"],
  },

  // Module 2
  {
    label: "Java Packages",
    aliases: ["Java package", "package", "packages", "package declaration", "package declarations"],
  },
  {
    label: "Model View Controller (MVC) design pattern",
    aliases: [
      "MVC", "MVC pattern", "MVC architecture", "MVC design pattern", "model view controller",
      "model-view-controller", "model view controller pattern", "model-view-controller pattern",
      "model view controller design pattern", "model-view-controller design pattern",
    ],
  },
  {
    label: "Simple Inheritance",
    aliases: [
      "inheritance", "class inheritance", "basic inheritance", "single inheritance",
      "extends keyword", "`extends`", "`extends` keyword",
    ],
  },
  {
    label: "Constructor Inheritance",
    aliases: [
      "inheriting constructors", "inherit constructors", "inherited constructors", "inherit a constructor",
      "inheritance of constructors", "constructors are inherited", "constructors get inherited",
    ],
  },
  {
    label: "Constructor Overriding",
    aliases: [
      "overriding constructors", "overriding a constructor", "override a constructor",
      "override constructors", "override constructor", "method and constructor overriding",
      "constructor and method overriding",
    ],
  },

  // Module 3
  {
    label: "Method Overriding",
    aliases: [
      "overriding methods", "overriding a method", "override a method", "override methods",
      "method overrides", "@Override", "override annotation", "method and constructor overriding",
      "constructor and method overriding",
    ],
  },
  {
    label: "Protected Visibility",
    aliases: ["protected", "protected access", "protected modifier", "protected keyword", "protected access modifier"],
  },
  {
    label: "Unified Modeling Language (UML)",
    aliases: ["UML", "unified modeling language", "unified modelling language", "UML diagram", "UML diagrams", "class diagram", "class diagrams"],
  },
  {
    label: "UML Generalization/Specialization",
    aliases: [
      "UML generalization", "UML specialization", "UML generalization and specialization",
      "generalization and specialization", "generalization/specialization", "generalization", "specialization",
      "generalization in UML", "specialization in UML", "generalization and specialization in UML",
      "generalisation", "specialisation", "generalisation and specialisation",
    ],
  },
  {
    label: "Static vs Non-Static",
    aliases: [
      "static versus non-static", "static vs nonstatic", "static and non-static", "static and nonstatic",
      "static vs instance", "class vs instance", "static", "non-static", "nonstatic", "static methods",
      "static method", "instance method", "instance methods", "static variable", "static variables",
      "instance variable", "instance variables", "static members", "instance members",
    ],
  },

  // Module 4
  { label: "Polymorphism", aliases: ["polymorphic", "runtime polymorphism", "subtype polymorphism"] },
  {
    label: "Abstract Classes",
    aliases: ["abstract class", "abstract base class", "abstract base classes", "abstract and concrete classes"],
  },
  { label: "Concrete Classes", aliases: ["concrete class", "abstract and concrete classes"] },
  {
    label: "Polymorphic ArrayLists",
    aliases: [
      "polymorphic ArrayList", "polymorphic array list", "polymorphic array lists", "polymorphic lists",
      "polymorphic list", "ArrayList polymorphism", "polymorphism with ArrayLists",
    ],
  },

  // Module 5
  {
    label: "Interfaces",
    aliases: [
      "interface", "Java interfaces", "Java interface", "implements keyword", "`implements`", "`implements` keyword",
    ],
  },
  {
    label: "Interface Polymorphism",
    aliases: [
      "polymorphism with interfaces", "polymorphism using interfaces", "polymorphism through interfaces",
      "polymorphism via interfaces", "interface-based polymorphism", "polymorphic interfaces",
      "polymorphism work with interfaces", "polymorphism works with interfaces", "interfaces support polymorphism",
    ],
  },

  // Module 6
  {
    label: "Multi-Dimensional Arrays",
    aliases: [
      "multi-dimensional array", "multidimensional arrays", "multidimensional array", "multi dimensional arrays",
      "multi dimensional array", "2D array", "2D arrays", "2-D array", "2-D arrays", "3D array", "3D arrays",
      "two-dimensional array", "two-dimensional arrays", "two dimensional array", "two dimensional arrays",
      "three-dimensional array", "three-dimensional arrays", "arrays of arrays", "array of arrays",
    ],
  },
  {
    label: "Program Data - Stack vs Heap",
    aliases: [
      "stack vs heap", "stack versus heap", "stack and heap", "heap and stack", "heap vs stack",
      "stack or heap", "stack memory", "heap memory", "stack allocation", "heap allocation", "call stack",
      "the stack", "the heap",
    ],
  },
  {
    label: "Value Types and Reference Types",
    aliases: [
      "value types vs reference types", "value types versus reference types", "value type", "value types",
      "reference type", "reference types", "value and reference types", "value vs reference types",
      "primitive vs reference types", "primitive and reference types", "primitive type", "primitive types",
    ],
  },

  { label: "Final Exam", aliases: ["final examination", "course final"] },
  { label: "Final Project", aliases: ["final project presentation", "course project"] },
] as const satisfies readonly KeyphraseVocabularyEntry[];

/** Fallback vocabulary for course and programming phrases that inference can miss. */
export const KNOWN_PHRASES: readonly (string | KeyphraseVocabularyEntry)[] = [
  ...OOP_COURSE_TOPICS,
  "for loop", "for loops", "while loop", "while loops", "switch statement", "switch statements",
];
