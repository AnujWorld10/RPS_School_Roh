export type AcademicStage = {
  classes: string
  introduction: string
  learningGoals: { title: string; description: string }[]
  subjectExamples: string[]
  experiences: string[]
}

export const academicStageContent: Record<string, AcademicStage> = {
  'Primary (Class I–V)': {
    classes: 'Classes I–V',
    introduction: 'A supportive stage for building strong learning habits, exploring core ideas, and developing confidence as a young learner.',
    learningGoals: [
      { title: 'Strong foundations', description: 'Develop early confidence in reading, writing, mathematical thinking, and communication.' },
      { title: 'Curiosity and exploration', description: 'Use questions, observation, and practical activities to make sense of new ideas.' },
      { title: 'Learning together', description: 'Practice listening, sharing ideas, and working cooperatively with classmates.' },
      { title: 'Growing independence', description: 'Build organization, perseverance, and confidence in taking on new tasks.' },
    ],
    subjectExamples: [
      'English',
      'Hindi or the school’s chosen language',
      'Mathematics',
      'Environmental Studies (EVS)',
      'Art Education',
      'Health and Physical Education',
      'Computer or digital literacy, where offered',
    ],
    experiences: ['Reading and storytelling', 'Hands-on investigations', 'Creative projects', 'Group discussion and presentation'],
  },
  'Middle School (Class VI–VIII)': {
    classes: 'Classes VI–VIII',
    introduction: 'A bridge into deeper subject learning, where students strengthen core knowledge and begin to take greater ownership of their progress.',
    learningGoals: [
      { title: 'Deeper understanding', description: 'Connect ideas across subjects and explain how students arrived at an answer.' },
      { title: 'Critical thinking', description: 'Compare information, consider evidence, and develop reasoned points of view.' },
      { title: 'Independent learning', description: 'Strengthen planning, study routines, research, and responsible use of resources.' },
      { title: 'Communication and teamwork', description: 'Share ideas clearly and contribute thoughtfully to collaborative work.' },
    ],
    subjectExamples: [
      'English and Hindi',
      'Third language, as offered by the school',
      'Mathematics',
      'Science',
      'Social Science',
      'Computer or skill education, as offered',
      'Art Education',
      'Health and Physical Education',
    ],
    experiences: ['Research and inquiry projects', 'Experiments and demonstrations', 'Presentations and discussion', 'Collaborative problem-solving'],
  },
  'Secondary (Class IX–X)': {
    classes: 'Classes IX–X',
    introduction: 'A focused stage for consolidating subject knowledge, strengthening analytical skills, and preparing for important academic milestones.',
    learningGoals: [
      { title: 'Subject mastery', description: 'Strengthen understanding through regular practice, revision, and application.' },
      { title: 'Analytical thinking', description: 'Interpret information, evaluate evidence, and solve increasingly complex problems.' },
      { title: 'Effective study habits', description: 'Develop realistic plans for practice, review, and preparation for assessments.' },
      { title: 'Future awareness', description: 'Reflect on interests and begin exploring possible next steps in learning.' },
    ],
    subjectExamples: [
      'English Language and Literature',
      'Hindi or another school language',
      'Mathematics (Basic or Standard, where offered)',
      'Science',
      'Social Science',
      'Skill or elective subject, as offered',
      'Art Education',
      'Health and Physical Education',
    ],
    experiences: ['Structured revision and practice', 'Subject-based investigations', 'Research and written assignments', 'Guidance on study planning'],
  },
  'Senior Secondary (Class XI–XII)': {
    classes: 'Classes XI–XII',
    introduction: 'A transition toward advanced study, thoughtful subject choices, and preparation for further education and future goals.',
    learningGoals: [
      { title: 'Advanced learning', description: 'Engage deeply with the subjects and pathways offered by the school.' },
      { title: 'Independent scholarship', description: 'Strengthen research, analysis, academic writing, and self-directed study.' },
      { title: 'Purposeful preparation', description: 'Build consistent routines for assessments and future-study planning.' },
      { title: 'Personal direction', description: 'Reflect on interests, strengths, and potential routes beyond school.' },
    ],
    subjectExamples: [
      'English Core or Elective and other language options',
      'Science options: Physics, Chemistry, Biology, and Mathematics',
      'Commerce options: Accountancy, Business Studies, and Economics',
      'Humanities options: History, Political Science, and Geography',
      'Computer Science, Informatics Practices, or skill electives, where offered',
      'Physical Education and other school-approved electives',
    ],
    experiences: ['Subject-focused projects', 'Independent research and presentations', 'Assessment preparation', 'Further-study planning'],
  },
}
